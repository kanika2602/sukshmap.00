from pathlib import Path
import streamlit as st
import numpy as np
import torch
from PIL import Image
from src.data import preprocess_image
from src.clouds import estimate_cloud_mask
from src.inference import load_classifier, mc_predict

st.set_page_config(page_title="Sukshmap | Satellite Analyzer", page_icon="🛰️", layout="wide")
st.title("🛰️ Sukshmap — Satellite Image Analyzer")
st.caption("EuroSAT land-cover classification • image enhancement • uncertainty • cloud-mask estimate")

checkpoint = Path("models/sukshmap_transformer.pt")
uploaded = st.file_uploader("Upload a satellite image", type=["jpg", "jpeg", "png", "tif", "tiff"])
if not uploaded:
    st.info("Upload a satellite image to begin. Train the model first using the README instructions.")
    st.stop()

image = Image.open(uploaded).convert("RGB")
raw, denoised, resized = preprocess_image(image, size=64)
left, mid, right = st.columns(3)
left.image(raw, caption="Original", use_container_width=True)
mid.image(denoised, caption="OpenCV denoised", use_container_width=True)
right.image(resized, caption="64 × 64 model input", use_container_width=True)

mask = estimate_cloud_mask(raw)
overlay = raw.copy()
overlay[mask > 0] = (255, 40, 40)
c1, c2 = st.columns(2)
c1.image(mask, caption="Estimated cloud mask", clamp=True, use_container_width=True)
c2.image(overlay, caption="Cloud-mask overlay (red)", use_container_width=True)
cloud_pct = float((mask > 0).mean() * 100)
st.metric("Estimated bright-cloud coverage", f"{cloud_pct:.1f}%")

if not checkpoint.exists():
    st.warning("Classifier weights are not present yet. Run: python train_classifier.py --epochs 8")
    st.stop()

device = "cuda" if torch.cuda.is_available() else "cpu"
model, classes = load_classifier(checkpoint, device)
tensor = torch.tensor(resized.astype(np.float32).transpose(2,0,1)/255.0).unsqueeze(0)
with st.spinner("Running prediction and MC-dropout uncertainty..."):
    probabilities, entropy, spread = mc_predict(model, tensor, passes=30, device=device)
idx = int(probabilities.argmax())
st.subheader("Land-cover result")
a, b, c = st.columns(3)
a.metric("Predicted class", classes[idx])
b.metric("Mean confidence", f"{probabilities[idx]*100:.1f}%")
c.metric("Predictive entropy", f"{entropy:.3f}")
st.caption(f"MC-dropout probability spread: {spread:.4f} (higher values indicate less stable predictions)")
st.subheader("Class probabilities")
st.bar_chart({name: float(probabilities[i]) for i, name in enumerate(classes)})
