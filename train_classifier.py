import argparse, json
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.utils.data import DataLoader
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, accuracy_score
from src.data import discover_dataset, EuroSATDataset
from src.model import PatchTransformer

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="data/EuroSAT_RGB")
    ap.add_argument("--epochs", type=int, default=8)
    ap.add_argument("--batch-size", type=int, default=32)
    ap.add_argument("--lr", type=float, default=3e-4)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()
    torch.manual_seed(args.seed); np.random.seed(args.seed)
    classes, samples = discover_dataset(args.data)
    paths = np.array([x[0] for x in samples]); labels = np.array([x[1] for x in samples])
    train_p, test_p, train_y, test_y = train_test_split(
        paths, labels, test_size=0.2, random_state=args.seed, stratify=labels
    )
    train_p, val_p, train_y, val_y = train_test_split(
        train_p, train_y, test_size=0.15, random_state=args.seed, stratify=train_y
    )
    pack = lambda p, y: list(zip(p.tolist(), y.tolist()))
    train_dl = DataLoader(EuroSATDataset(pack(train_p, train_y), augment=True), batch_size=args.batch_size, shuffle=True, num_workers=0)
    val_dl = DataLoader(EuroSATDataset(pack(val_p, val_y)), batch_size=args.batch_size, num_workers=0)
    test_dl = DataLoader(EuroSATDataset(pack(test_p, test_y)), batch_size=args.batch_size, num_workers=0)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    model = PatchTransformer(len(classes)).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr)
    loss_fn = nn.CrossEntropyLoss()
    best = 0.0
    Path("models").mkdir(exist_ok=True)
    for epoch in range(args.epochs):
        model.train(); running = 0.0
        for x, y in train_dl:
            x, y = x.to(device), y.to(device)
            optimizer.zero_grad()
            loss = loss_fn(model(x), y)
            loss.backward(); optimizer.step()
            running += loss.item() * len(y)
        model.eval(); correct = total = 0
        with torch.no_grad():
            for x, y in val_dl:
                pred = model(x.to(device)).argmax(1).cpu()
                correct += int((pred == y).sum()); total += len(y)
        val_acc = correct / max(total, 1)
        print(f"Epoch {epoch+1}/{args.epochs} | loss={running/len(train_dl.dataset):.4f} | val_acc={val_acc:.4f}")
        if val_acc >= best:
            best = val_acc
            torch.save({"state_dict": model.state_dict(), "classes": classes}, "models/sukshmap_transformer.pt")
    model.eval(); truth=[]; pred=[]
    with torch.no_grad():
        for x, y in test_dl:
            pred.extend(model(x.to(device)).argmax(1).cpu().tolist()); truth.extend(y.tolist())
    print("Test accuracy:", accuracy_score(truth, pred))
    print(classification_report(truth, pred, target_names=classes, zero_division=0))
    with open("models/classes.json", "w") as f: json.dump(classes, f, indent=2)
    print("Saved: models/sukshmap_transformer.pt")

if __name__ == "__main__": main()
