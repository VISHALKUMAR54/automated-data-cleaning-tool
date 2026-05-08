import os
import pandas as pd
from tools import profiling
from tools import cleaning

def create_sample_data():
    df = pd.DataFrame({
        'id': [1, 2, 2, 4, 5, None],
        'name': ['Alice ', 'Bob', 'bob ', 'David', 'Eve', 'Eve'],
        'age': [25.0, 30.0, None, 40.0, -5.0, 22.0],
        'email': ['alice@test.com', 'bob@test', 'bob@test.com', 'david@test.com', 'invalid-email', None]
    })
    
    os.makedirs('data_sessions/test_session', exist_ok=True)
    df.to_parquet('data_sessions/test_session/v0.parquet')
    print("OK: Sample data created")

def test_profiling():
    print("\n--- Testing Profiling Tools ---")
    try:
        res = profiling.get_basic_info.invoke({"session_id": "test_session"})
        print("OK get_basic_info:", "Success" if "rows" in str(res) else "Failed")
        
        res = profiling.detect_duplicates.invoke({"session_id": "test_session"})
        print("OK detect_duplicates:", "Success" if "duplicate_rows" in str(res) else "Failed")
        
        res = profiling.analyze_missing_values.invoke({"session_id": "test_session"})
        print("OK analyze_missing_values:", "Success" if "per_column" in str(res) else "Failed")
    except Exception as e:
        print(f"FAIL Profiling Test Failed: {e}")

def test_cleaning():
    print("\n--- Testing Cleaning Tools ---")
    try:
        res = cleaning.remove_duplicates.invoke({"session_id": "test_session", "parameters": {}})
        print("OK remove_duplicates:", "Success" if "rows_affected" in str(res) else "Failed")
        
        res = cleaning.standardize_column_names.invoke({"session_id": "test_session", "parameters": {}})
        print("OK standardize_column_names:", "Success" if "renames" in str(res).lower() else "Failed")
        
    except Exception as e:
        print(f"FAIL Cleaning Test Failed: {e}")

if __name__ == "__main__":
    create_sample_data()
    test_profiling()
    test_cleaning()
    print("\nDONE Tool tests complete.")
