from sympy import simplify
from latex2sympy2 import latex2sympy

def verify_proof_step(raw_latex: str):
    """
    Splits the cleaned LaTeX into steps (separated by \\) 
    and checks if Step 2 logically follows from Step 1.
    """
    try:
        # Split equations by newline (thanks to our Arrow Fix in hybrid_engine)
        lines = [line.strip() for line in raw_latex.split('\\\\') if line.strip()]
        
        if len(lines) < 2:
            return {"is_valid": True, "message": "Single statement parsed."}

        # Parse the first two steps
        step1_expr = latex2sympy(lines[0])
        step2_expr = latex2sympy(lines[1])

        # Basic implication check (Step 1 - Step 2 == 0)
        # Note: This is simplified for algebra. You can expand your assertion logic here.
        if simplify(step1_expr - step2_expr) == 0:
            return {"is_valid": True, "message": "Logically Valid Implication"}
        else:
            return {"is_valid": False, "message": "Mathematical Contradiction Detected"}
            
    except Exception as e:
        print(f"Logic Engine Error: {e}")
        # If SymPy fails to parse, we return False safely
        return {"is_valid": False, "message": f"Parsing Error"}