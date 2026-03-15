def preprocess_and_segment(image):
    # Since the React frontend (react-easy-crop) perfectly isolates the math step,
    # we just return the full cropped image as a single "strip" to avoid breaking the pipeline.
    return [image]