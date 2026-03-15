from fastapi import APIRouter, UploadFile, File
from app.core.hybrid_engine import hybrid_engine
from app.core.logic_engine import verify_proof_step
from PIL import Image
import io

router = APIRouter()

@router.post("/verify")
async def verify_proof_upload(file: UploadFile = File(...)):
    # 1. Read Image
    image_data = await file.read()
    image = Image.open(io.BytesIO(image_data)).convert("RGB")
    
    # 2. Run Neuro-Symbolic OCR (Dual Stream + Llama3)
    raw_latex = hybrid_engine.analyze_image(image)
    
    # 3. Run Symbolic Logic Check
    logic_result = verify_proof_step(raw_latex)
    
    return {
        "raw_text": raw_latex,
        "isValid": logic_result["is_valid"],
        "step2": logic_result.get("message", "")
    }