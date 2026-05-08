import requests
import os

BASE_URL = "http://localhost:4000"
FILE_PATH = "../test_uploads/dummy_data_cleaning_dataset.csv"

def test_flow():
    print(f"Uploading {FILE_PATH}...")
    try:
        with open(FILE_PATH, 'rb') as f:
            files = {'file': f}
            r = requests.post(f"{BASE_URL}/api/upload", files=files)
    except Exception as e:
        print(f"Request failed: {e}")
        return
    
    if r.status_code != 200:
        print(f"Upload failed: {r.status_code}")
        print(r.text)
        return

    data = r.json()
    print("Upload successful!")
    print(f"Session ID: {data.get('sessionId')}")
    print(f"Quality Score: {data.get('qualityScoreBefore')}")
    print(f"Summary: {data.get('summary')}")
    
    if not data.get('summary'):
        print("AI Summary is missing!")
    
    if not data.get('profilingReport'):
        print("Profiling Report is missing!")

if __name__ == "__main__":
    test_flow()
