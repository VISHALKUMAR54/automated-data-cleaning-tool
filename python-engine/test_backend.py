import requests
import json
import time
import os

BASE_URL = "http://localhost:4000/api"

def upload_and_profile():
    file_path = r"d:\Automated_data_cleaning_tool\test_uploads\dummy_data_cleaning_dataset.csv"
    print(f"   -> Uploading {os.path.basename(file_path)}...")
    with open(file_path, "rb") as f:
        files = {"file": (os.path.basename(file_path), f, "text/csv")}
        data = {"user_id": "test_user_001", "project_name": "Integration Test Project"}
        res = requests.post(f"{BASE_URL}/upload", files=files, data=data)
        
    if res.status_code == 201:
        data = res.json()
        session_id = data.get("sessionId")
        print(f"   [OK] Upload successful. Session ID: {session_id}")
        return session_id
    else:
        print(f"   [FAIL] Upload failed: {res.status_code} - {res.text}")
        return None

def test_automated_mode():
    print("\n" + "="*50)
    print("  TESTING AUTOMATED MODE  ")
    print("="*50)
    
    session_id = upload_and_profile()
    if not session_id: return
    
    print("   -> Calling POST /api/cleaning/start (Automated)")
    res = requests.post(f"{BASE_URL}/cleaning/start", json={"sessionId": session_id, "mode": "automated"})
    if res.status_code != 200:
        print(f"   [FAIL] Start cleaning failed: {res.status_code} - {res.text}")
        return
    print(f"   [OK] Cleaning started successfully.")
    
    # Poll until complete
    while True:
        time.sleep(2)
        res = requests.get(f"{BASE_URL}/cleaning/status/{session_id}")
        if res.status_code != 200:
            print(f"   [FAIL] Get status failed: {res.status_code} - {res.text}")
            break
            
        status_data = res.json()
        status = status_data.get('status')
        print(f"   -> Graph Status: {status} | Steps completed: {status_data.get('steps_completed')} | Remaining: {status_data.get('steps_remaining')}")
        
        if status in ['complete', 'error']:
            break
            
    print(f"   [RESULT] Automated mode finished with status: {status}")

def test_supervised_mode():
    print("\n" + "="*50)
    print("  TESTING SUPERVISED MODE  ")
    print("="*50)
    
    session_id = upload_and_profile()
    if not session_id: return
    
    print("   -> Calling POST /api/cleaning/start (Supervised)")
    res = requests.post(f"{BASE_URL}/cleaning/start", json={"sessionId": session_id, "mode": "supervised"})
    if res.status_code != 200:
        print(f"   [FAIL] Start cleaning failed: {res.status_code} - {res.text}")
        return
    print(f"   [OK] Cleaning started successfully.")
    
    # Poll and resume
    while True:
        time.sleep(2)
        res = requests.get(f"{BASE_URL}/cleaning/status/{session_id}")
        if res.status_code != 200:
            print(f"   [FAIL] Get status failed: {res.status_code} - {res.text}")
            break
            
        status_data = res.json()
        status = status_data.get('status')
        current_tool = status_data.get('current_tool_call')
        
        print(f"   -> Graph Status: {status} | Tool: {current_tool.get('tool_name') if current_tool else 'None'}")
        
        if status == 'waiting_for_human':
            print("   [ACTION] Human review required. Approving step in 2 seconds...")
            time.sleep(2)
            resume_res = requests.post(f"{BASE_URL}/cleaning/resume", json={"sessionId": session_id, "action": "approve"})
            if resume_res.status_code == 200:
                print("   [OK] Resumed successfully.")
            else:
                print(f"   [FAIL] Resume failed: {resume_res.status_code} - {resume_res.text}")
                break
                
        elif status in ['complete', 'error']:
            break
            
    print(f"   [RESULT] Supervised mode finished with status: {status}")

def test_full_pipeline():
    test_automated_mode()
    test_supervised_mode()
    print("\n" + "="*70)
    print("                 ALL TESTS COMPLETE                 ")
    print("="*70 + "\n")

if __name__ == "__main__":
    test_full_pipeline()
