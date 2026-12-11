import argparse, zipfile
from pathlib import Path

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--zip", default="EuroSAT_RGB.zip")
    p.add_argument("--dest", default="data/EuroSAT_RGB")
    args = p.parse_args()
    archive = Path(args.zip)
    dest = Path(args.dest)
    if not archive.exists():
        raise SystemExit(f"Dataset ZIP not found: {archive.resolve()}")
    dest.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(archive) as z:
        z.extractall(dest)
    # Flatten a single wrapper directory when it contains class folders.
    dirs = [x for x in dest.iterdir() if x.is_dir()]
    if len(dirs) == 1 and any(x.is_dir() for x in dirs[0].iterdir()):
        wrapper = dirs[0]
        for item in wrapper.iterdir():
            target = dest / item.name
            if not target.exists():
                item.rename(target)
        try: wrapper.rmdir()
        except OSError: pass
    classes = [x.name for x in dest.iterdir() if x.is_dir()]
    print(f"Dataset root: {dest.resolve()}")
    print(f"Class folders ({len(classes)}): {sorted(classes)}")
    if not classes:
        print("WARNING: No class folders found. Expected one folder per class.")

if __name__ == "__main__":
    main()
