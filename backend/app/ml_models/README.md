# Face models

| File | Model | Size | Source | License |
|---|---|---|---|---|
| `face_detection_yunet_2023mar.onnx` | YuNet face detector | 0.2 MB | [opencv_zoo/face_detection_yunet](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet) | MIT |
| `face_recognition_sface_2021dec.onnx` | SFace face recognizer (128-d embeddings) | 39 MB | [opencv_zoo/face_recognition_sface](https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface) | Apache 2.0 |

Both are loaded with OpenCV's `cv2.FaceDetectorYN` and `cv2.FaceRecognizerSF` (OpenCV 4.10 or later).
They are committed to the repo so deployment needs no download step.

The smaller int8 SFace file is not used: OpenCV 5's new DNN engine can't run it.
