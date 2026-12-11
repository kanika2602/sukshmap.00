import cv2
import numpy as np

def estimate_cloud_mask(rgb):
    """Notebook-style heuristic: bright pixels with low HSV saturation."""
    hsv = cv2.cvtColor(np.asarray(rgb, dtype=np.uint8), cv2.COLOR_RGB2HSV)
    h, s, v = cv2.split(hsv)
    mask = ((v > 180) & (s < 90)).astype(np.uint8) * 255
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)
    return mask
