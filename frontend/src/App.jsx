import { useState, useRef, useCallback, useEffect } from 'react';
import Webcam from 'react-webcam';
import Cropper from 'react-easy-crop';
import axios from 'axios';
import { Camera, Upload, RefreshCw, Check, X, Loader2, ScanLine, Crop, ZoomIn, RotateCw } from 'lucide-react';
import 'katex/dist/katex.min.css';
import katex from 'katex'; // Direct import
import './App.css';

// --- HELPER: SAFE MATH RENDERER ---
// This replaces the broken <BlockMath> component
const MathDisplay = ({ latex }) => {
  const containerRef = useRef(null);

  useEffect(() => {
    if (containerRef.current) {
      katex.render(latex, containerRef.current, {
        throwOnError: false,
        displayMode: true // Centers the equation
      });
    }
  }, [latex]);

  return <div ref={containerRef} />;
};

// --- HELPER: CROP IMAGES ---
const createImage = (url) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener('load', () => resolve(image));
    image.addEventListener('error', (error) => reject(error));
    image.src = url;
  });

const getRadianAngle = (degreeValue) => (degreeValue * Math.PI) / 180;

const getCroppedImg = async (imageSrc, pixelCrop, rotation = 0) => {
  const image = await createImage(imageSrc);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  const maxSize = Math.max(image.width, image.height);
  const safeArea = 2 * ((maxSize / 2) * Math.sqrt(2));

  canvas.width = safeArea;
  canvas.height = safeArea;

  ctx.translate(safeArea / 2, safeArea / 2);
  ctx.rotate(getRadianAngle(rotation));
  ctx.translate(-safeArea / 2, -safeArea / 2);

  ctx.drawImage(
    image,
    safeArea / 2 - image.width * 0.5,
    safeArea / 2 - image.height * 0.5
  );

  const data = ctx.getImageData(0, 0, safeArea, safeArea);

  canvas.width = pixelCrop.width;
  canvas.height = pixelCrop.height;

  ctx.putImageData(
    data,
    0 - safeArea / 2 + image.width * 0.5 - pixelCrop.x,
    0 - safeArea / 2 + image.height * 0.5 - pixelCrop.y
  );

  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      resolve(new File([blob], "cropped.jpg", { type: "image/jpeg" }));
    }, 'image/jpeg');
  });
};

export default function App() {
  const [file, setFile] = useState(null);
  const [rawPreview, setRawPreview] = useState(null);
  const [croppedPreview, setCroppedPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState('upload'); 
  const [cropping, setCropping] = useState(false);
  
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);

  const webcamRef = useRef(null);

  const handleFile = (e) => {
    if (e.target.files[0]) {
      const url = URL.createObjectURL(e.target.files[0]);
      setRawPreview(url);
      setCropping(true);
      setResult(null);
      setZoom(1);
      setRotation(0);
    }
  };

  const capture = useCallback(() => {
    const src = webcamRef.current.getScreenshot();
    if (src) {
      setRawPreview(src);
      setCropping(true);
      setResult(null);
      setZoom(1);
      setRotation(0);
    }
  }, [webcamRef]);

  const onCropComplete = useCallback((croppedArea, croppedAreaPixels) => {
    setCroppedAreaPixels(croppedAreaPixels);
  }, []);

  const showCroppedImage = async () => {
    try {
      const croppedFile = await getCroppedImg(rawPreview, croppedAreaPixels, rotation);
      setFile(croppedFile);
      setCroppedPreview(URL.createObjectURL(croppedFile));
      setCropping(false);
    } catch (e) {
      console.error(e);
    }
  };

  const verify = async () => {
    if (!file) return;
    setLoading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
        const res = await axios.post('http://127.0.0.1:8000/verify', formData);
        setResult(res.data);
    } catch (err) {
        alert("Verification Failed: Backend might be offline");
    } finally {
        setLoading(false);
    }
  };

  const reset = () => {
    setRawPreview(null);
    setCroppedPreview(null);
    setFile(null);
    setResult(null);
    setCropping(false);
  };

  return (
    <div className="app-container">
      <div className="background-glow"><div className="blob blob-1"></div><div className="blob blob-2"></div></div>
      <div className="glass-card">
        <div className="header">
          <div className="title"><h1>Assertion-Level Proof Verification</h1><p>Hybrid Engine v2.0</p></div>
          <div className="mode-switch">
             <button className={mode === 'upload' ? 'active' : ''} onClick={() => {setMode('upload'); reset();}}>Upload</button>
             <button className={mode === 'camera' ? 'active' : ''} onClick={() => {setMode('camera'); reset();}}>Camera</button>
          </div>
        </div>

        <div className="display-area">
          {cropping && rawPreview ? (
            <div className="cropper-wrapper" style={{position: 'absolute', inset: 0, zIndex: 50, background: '#111'}}>
               <Cropper
                 image={rawPreview}
                 crop={crop}
                 zoom={zoom}
                 rotation={rotation}
                 aspect={4 / 3}
                 onCropChange={setCrop}
                 onCropComplete={onCropComplete}
                 onZoomChange={setZoom}
                 onRotationChange={setRotation}
                 objectFit="contain"
                 restrictPosition={false}
               />
               
               <div style={{
                   position: 'absolute', bottom: 10, left: 10, right: 10, 
                   background: 'rgba(0,0,0,0.8)', padding: '10px', borderRadius: '12px',
                   display: 'flex', flexDirection: 'column', gap: '8px', zIndex: 60
               }}>
                  <div style={{display: 'flex', gap: 10, alignItems: 'center', color: 'white'}}>
                     <ZoomIn size={16} />
                     <input type="range" min={1} max={3} step={0.1} value={zoom} onChange={(e) => setZoom(e.target.value)} style={{width: '100%'}} />
                  </div>
                  <div style={{display: 'flex', gap: 10, alignItems: 'center', color: 'white'}}>
                     <RotateCw size={16} />
                     <input type="range" min={0} max={360} step={1} value={rotation} onChange={(e) => setRotation(e.target.value)} style={{width: '100%'}} />
                  </div>
                  <button onClick={showCroppedImage} className="action-btn btn-primary" style={{width: '100%', marginTop: 5}}><Crop size={16}/> Done</button>
               </div>
            </div>
          ) : (
            <>
              {loading && <div className="scan-line"></div>}
              {mode === 'camera' && !rawPreview ? (
                 <Webcam ref={webcamRef} screenshotFormat="image/jpeg" style={{width: '100%', height: '100%', objectFit: 'cover'}} />
              ) : croppedPreview ? (
                 <img src={croppedPreview} alt="Proof" style={{width: '100%', height: '100%', objectFit: 'contain'}} />
              ) : (
                 <div className="placeholder"><Upload size={40} style={{opacity: 0.5}} /><div>Drop proof image</div></div>
              )}
              {mode === 'upload' && !rawPreview && (
                  <input type="file" onChange={handleFile} style={{position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer'}} />
              )}
            </>
          )}
        </div>

        <div className="controls">
          {result && (
            <div className={`result-box ${result.isValid ? 'valid' : 'invalid'}`}>
               {result.isValid ? <Check /> : <X />}
               <div style={{width: '100%'}}>
                 <strong>{result.isValid ? 'LOGIC VERIFIED' : 'FAILED'}</strong>
                 <div className="result-msg">{result.step2}</div>
                 <div style={{marginTop: 8, padding: 8, background: 'rgba(0,0,0,0.2)', borderRadius: 4}}>
                    <MathDisplay latex={result.raw_text} />
                 </div>
               </div>
            </div>
          )}

          <div className="btn-group">
            {!cropping && (rawPreview || croppedPreview) ? (
              <button className="action-btn btn-secondary" onClick={reset}><RefreshCw size={16} /> Reset</button>
            ) : mode === 'camera' && !cropping ? (
              <button className="action-btn btn-secondary" onClick={capture}><Camera size={16} /> Capture</button>
            ) : null}

            {!cropping && (
                <button className="action-btn btn-primary" onClick={verify} disabled={!file || loading}>
                {loading ? <Loader2 className="spin" size={16} /> : <ScanLine size={16} />}
                {loading ? "Fusing AI Models..." : "Verify Proof"}
                </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}