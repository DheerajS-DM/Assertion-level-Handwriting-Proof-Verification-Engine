import os
import re
import torch
import ollama
import numpy as np
from PIL import Image, ImageOps
from app.core.image_processing import preprocess_and_segment

try:
    from pix2tex.cli import LatexOCR
    print("✅ Import Successful: pix2tex.cli.LatexOCR")
except ImportError as e:
    print(f"❌ Import Failed: pix2tex ({e})")
    LatexOCR = None

try:
    from cnocr import CnOcr
except ImportError:
    CnOcr = None

class HybridEngine:
    def __init__(self):
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        print(f"🚀 Initializing Hybrid Engine on {self.device}...")

        self.judge_model = "llama3"
        try:
            ollama.list()
            print(f"✅ Judge (Ollama: {self.judge_model}) Ready")
        except:
            print("⚠️ Ollama offline. Fusion disabled.")
            self.judge_model = None

        self.math_model = None
        if LatexOCR:
            try:
                self.math_model = LatexOCR()
                print("✅ Stream A: Local Math OCR Model Loaded Successfully")
            except Exception as e:
                print(f"❌ Failed to load Math OCR Model: {e}")

        self.text_model = None
        if CnOcr:
            try:
                self.text_model = CnOcr(det_model_name='en_PP-OCRv3_det', rec_model_name='en_PP-OCRv3_rec')
                print("✅ Stream B: CnOCR Loaded")
            except:
                try:
                    self.text_model = CnOcr()
                    print("✅ Stream B: CnOCR Loaded (Default)")
                except:
                    print("⚠️ CnOCR Failed to load.")

    def analyze_image(self, original_image):
        line_strips = preprocess_and_segment(original_image)
        full_text_result = []

        print(f"🔍 Detected {len(line_strips)} lines. Running Dual Streams...")

        for i, strip in enumerate(line_strips):
            math_raw = self._run_latex_ocr(strip)
            text_raw = self._run_cnocr(strip)
            final_text = self._fuse_readings(math_raw, text_raw)
            full_text_result.append(final_text)

        return "\n".join(full_text_result)

    def _run_latex_ocr(self, strip):
        if not self.math_model: return ""
        try:
            latex_output = self.math_model(strip)
            return str(latex_output).strip()
        except Exception as e:
            return ""

    def _run_cnocr(self, strip):
        if not self.text_model: return ""
        try:
            if strip.mode != "RGB":
                strip = strip.convert("RGB")
            img_np = np.array(strip)
            res = self.text_model.ocr(img_np)
            if res:
                return " ".join([line['text'] for line in res])
            return ""
        except:
            return ""

    def _fuse_readings(self, math_read, text_read):
        if not math_read and not text_read: return ""
        if not self.judge_model: return math_read if math_read else text_read

        suspicious_symbols = ["\\lim", "\\int", "\\sum", "operatorname", "\\frac"]
        is_math_suspicious = any(s in math_read for s in suspicious_symbols) and len(text_read) < 10
        
        guidance = "Trust Structure: AUTO."
        if is_math_suspicious:
            guidance = "WARNING: Input A might be hallucinating complex math. Trust Input B (Simple Text) if it looks safer."

        prompt = (
            f"SYSTEM: You are a deterministic math extraction engine. \n"
            f"INPUT A (LatexOCR): {math_read}\n"
            f"INPUT B (CnOCR): {text_read}\n\n"
            f"GUIDANCE: {guidance}\n"
            f"TASK: Output the SIMPLEST valid LaTeX equation that matches the inputs.\n"
            f"OUTPUT (Raw String Only):"
        )

        try:
            response = ollama.chat(
                model=self.judge_model, 
                messages=[{'role': 'user', 'content': prompt}],
                options={'temperature': 0} 
            )
            clean = response['message']['content'].strip()
            return self._clean_output(clean)
        except:
            return math_read if math_read else text_read

    def _clean_output(self, text):
        if "`" in text:
            candidates = re.findall(r'`([^`]+)`', text)
            if candidates: text = max(candidates, key=len)
        
        lines = text.split('\n')
        math_lines = [line for line in lines if any(c in line for c in "0123456789=")]
        if math_lines: text = " ".join(math_lines)

        text = text.replace("latex", "").replace("Here is", "").replace("Result:", "").strip()
        
        # The crash-prevention Arrow Fix
        text = text.replace("\\Rightarrow", " \\\\ ").replace("\\implies", " \\\\ ")
        
        return text

try:
    hybrid_engine = HybridEngine()
except Exception as e:
    print(f"\n🔥 CRITICAL ENGINE CRASH: {e}")
    class DummyEngine:
        def analyze_image(self, img): return "Error"
    hybrid_engine = DummyEngine()