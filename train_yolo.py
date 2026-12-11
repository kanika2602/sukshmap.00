"""Optional YOLO classification route. Requires ultralytics and internet for starter weights."""
from pathlib import Path
import shutil
from sklearn.model_selection import train_test_split
from src.data import discover_dataset, IMAGE_EXTS

def main():
    from ultralytics import YOLO
    root=Path("data/EuroSAT_RGB"); classes,samples=discover_dataset(root)
    out=Path("data/eurosat_yolo")
    for split in ("train","val","test"):
        for c in classes: (out/split/c).mkdir(parents=True,exist_ok=True)
    for c in classes:
        items=[Path(p) for p,y in samples if y==classes.index(c)]
        train, test=train_test_split(items,test_size=.2,random_state=42)
        train, val=train_test_split(train,test_size=.15,random_state=42)
        for split, group in (("train",train),("val",val),("test",test)):
            for p in group:
                dest=out/split/c/p.name
                if not dest.exists(): shutil.copy2(p,dest)
    model=YOLO("yolo11n-cls.pt")
    model.train(data=str(out),epochs=15,imgsz=224,batch=32)
    print("YOLO training complete.")
if __name__=="__main__": main()
