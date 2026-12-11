from pathlib import Path
import numpy as np
import torch
from .model import PatchTransformer

def load_classifier(checkpoint, device):
    payload = torch.load(checkpoint, map_location=device)
    classes = payload["classes"]
    model = PatchTransformer(len(classes)).to(device)
    model.load_state_dict(payload["state_dict"])
    model.eval()
    return model, classes

@torch.no_grad()
def mc_predict(model, image_tensor, passes=30, device="cpu"):
    """MC dropout: keep dropout active while evaluating repeated predictions."""
    model.eval()
    for module in model.modules():
        if isinstance(module, torch.nn.Dropout):
            module.train()
    probs = []
    for _ in range(passes):
        logits = model(image_tensor.to(device))
        probs.append(torch.softmax(logits, dim=1).cpu().numpy()[0])
    arr = np.stack(probs)
    mean_prob = arr.mean(axis=0)
    entropy = float(-(mean_prob * np.log(mean_prob + 1e-8)).sum())
    spread = float(arr.std(axis=0).mean())
    return mean_prob, entropy, spread
