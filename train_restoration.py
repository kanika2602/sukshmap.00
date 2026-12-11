"""Optional compact GAN-style restoration experiment, inspired by PDF pages 4–5."""
import argparse
from pathlib import Path
import cv2, numpy as np, torch
from torch import nn
from torch.utils.data import Dataset, DataLoader
from src.data import discover_dataset, preprocess_image

class PairDataset(Dataset):
    def __init__(self, samples): self.samples = samples
    def __len__(self): return len(self.samples)
    def __getitem__(self, i):
        path, _ = self.samples[i]
        _, _, clean = preprocess_image(cv2.cvtColor(cv2.imread(path), cv2.COLOR_BGR2RGB), 64)
        low = cv2.resize(clean, (16,16), interpolation=cv2.INTER_AREA)
        degraded = cv2.resize(low, (64,64), interpolation=cv2.INTER_LINEAR)
        degraded = np.clip(degraded.astype(np.float32) + np.random.normal(0, 3, clean.shape), 0, 255)
        to_tensor = lambda a: torch.tensor(a.transpose(2,0,1).copy()/255., dtype=torch.float32)
        return to_tensor(degraded), to_tensor(clean)

class Generator(nn.Module):
    def __init__(self):
        super().__init__()
        self.net = nn.Sequential(nn.Conv2d(3,64,3,padding=1),nn.ReLU(),
            nn.Conv2d(64,64,3,padding=1),nn.ReLU(),nn.Conv2d(64,3,3,padding=1),nn.Sigmoid())
    def forward(self,x): return self.net(x)

class Discriminator(nn.Module):
    def __init__(self):
        super().__init__()
        self.net=nn.Sequential(nn.Conv2d(3,32,4,2,1),nn.LeakyReLU(.2),
            nn.Conv2d(32,64,4,2,1),nn.BatchNorm2d(64),nn.LeakyReLU(.2),
            nn.AdaptiveAvgPool2d(1),nn.Flatten(),nn.Linear(64,1))
    def forward(self,x): return self.net(x)

def main():
    ap=argparse.ArgumentParser(); ap.add_argument("--data",default="data/EuroSAT_RGB"); ap.add_argument("--epochs",type=int,default=5); ap.add_argument("--batch-size",type=int,default=32); a=ap.parse_args()
    _, samples=discover_dataset(a.data); dl=DataLoader(PairDataset(samples),batch_size=a.batch_size,shuffle=True,num_workers=0)
    dev="cuda" if torch.cuda.is_available() else "cpu"; G=Generator().to(dev); D=Discriminator().to(dev)
    go=torch.optim.Adam(G.parameters(),lr=1e-4,betas=(.5,.999)); do=torch.optim.Adam(D.parameters(),lr=1e-4,betas=(.5,.999))
    adv=nn.BCEWithLogitsLoss(); l1=nn.L1Loss()
    for ep in range(a.epochs):
        G.train(); D.train(); gl=dloss=0
        for degraded,clean in dl:
            degraded,clean=degraded.to(dev),clean.to(dev)
            do.zero_grad(); fake=G(degraded).detach()
            loss_d=adv(D(clean),torch.ones(len(clean),1,device=dev))+adv(D(fake),torch.zeros(len(clean),1,device=dev))
            loss_d.backward(); do.step()
            go.zero_grad(); restored=G(degraded)
            loss_g=l1(restored,clean)+.002*adv(D(restored),torch.ones(len(clean),1,device=dev))
            loss_g.backward(); go.step(); gl+=loss_g.item(); dloss+=loss_d.item()
        print(f"Epoch {ep+1}/{a.epochs}: G={gl/len(dl):.4f} D={dloss/len(dl):.4f}")
    Path("models").mkdir(exist_ok=True); torch.save(G.state_dict(),"models/restoration_generator.pth")
    print("Saved models/restoration_generator.pth")
if __name__=="__main__": main()
