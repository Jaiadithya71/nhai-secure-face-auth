import os
import urllib.request

# Model download URLs
MODELS = {
    "MobileFaceNet.tflite": "https://raw.githubusercontent.com/syaringan357/Android-MobileFaceNet-MTCNN-FaceAntiSpoofing/master/app/src/main/assets/MobileFaceNet.tflite",
    "FaceAntiSpoofing.tflite": "https://raw.githubusercontent.com/syaringan357/Android-MobileFaceNet-MTCNN-FaceAntiSpoofing/master/app/src/main/assets/FaceAntiSpoofing.tflite"
}

def download_models():
    # Define local asset directories
    project_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    assets_dir = os.path.join(project_root, "assets")
    android_assets_dir = os.path.join(project_root, "android", "app", "src", "main", "assets")
    
    # Create directories if they do not exist
    os.makedirs(assets_dir, exist_ok=True)
    os.makedirs(android_assets_dir, exist_ok=True)
    
    print("Starting download of lightweight TFLite models...")
    
    for filename, url in MODELS.items():
        print(f"Downloading {filename} from {url}...")
        
        # Download path for shared assets
        dest_path = os.path.join(assets_dir, filename)
        # Download path for android assets
        android_dest_path = os.path.join(android_assets_dir, filename)
        
        try:
            # Download file
            urllib.request.urlretrieve(url, dest_path)
            # Copy to Android assets
            with open(dest_path, "rb") as f_src:
                data = f_src.read()
                with open(android_dest_path, "wb") as f_dest:
                    f_dest.write(data)
            
            size_mb = os.path.getsize(dest_path) / (1024 * 1024)
            print(f"Successfully downloaded {filename} ({size_mb:.2f} MB)")
            
        except Exception as e:
            print(f"Error downloading {filename}: {e}")

if __name__ == "__main__":
    download_models()
