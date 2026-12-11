from pathlib import Path
import cv2
import numpy as np
from PIL import Image
from torch.utils.data import Dataset

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".tif", ".tiff", ".bmp"}

def preprocess_image(image, size=64):
    """Input PIL image or RGB ndarray. Returns raw, denoised, resized RGB arrays."""
    if isinstance(image, Image.Image):
        rgb = np.asarray(image.convert("RGB"))
    else:
        rgb = np.asarray(image)
        if rgb.ndim == 2:
            rgb = cv2.cvtColor(rgb, cv2.COLOR_GRAY2RGB)
        if rgb.shape[-1] == 4:
            rgb = rgb[..., :3]
    rgb = np.ascontiguousarray(rgb.astype(np.uint8))
    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    denoised_bgr = cv2.fastNlMeansDenoisingColored(bgr, None, 5, 5, 7, 21)
    denoised = cv2.cvtColor(denoised_bgr, cv2.COLOR_BGR2RGB)
    resized = cv2.resize(denoised, (size, size), interpolation=cv2.INTER_AREA)
    return rgb, denoised, resized

def discover_dataset(root):
    root = Path(root)
    if not root.exists():
        raise FileNotFoundError(f"Dataset folder does not exist: {root}")
    classes = sorted(p for p in root.iterdir() if p.is_dir())
    samples = []
    for idx, folder in enumerate(classes):
        for f in folder.rglob("*"):
            if f.is_file() and f.suffix.lower() in IMAGE_EXTS:
                samples.append((str(f), idx))
    if not samples:
        raise RuntimeError(f"No images found under {root}. Expected class subfolders.")
    return [p.name for p in classes], samples

class EuroSATDataset(Dataset):
    def __init__(self, samples, size=64, augment=False):
        self.samples, self.size, self.augment = samples, size, augment
    def __len__(self): return len(self.samples)
    def __getitem__(self, index):
        path, label = self.samples[index]
        image = Image.open(path).convert("RGB")
        _, _, arr = preprocess_image(image, self.size)
        if self.augment and np.random.rand() < 0.5:
            arr = np.fliplr(arr).copy()
        x = (arr.astype(np.float32) / 255.0).transpose(2, 0, 1)
        import torch
        return torch.tensor(x, dtype=torch.float32), int(label)
