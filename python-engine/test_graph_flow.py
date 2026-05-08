"""End-to-end test for the cleaning graph flow."""
import asyncio
import uuid
import httpx

async def test():
    async with httpx.AsyncClient(base_url="http://localhost:8000", timeout=60) as c:
        sid = str(uuid.uuid4())
        print(f"Session: {sid}")

        # Upload
        with open("../test_uploads/dummy_data_cleaning_dataset.csv", "rb") as f:
            r = await c.post("/intake/upload", files={"file": ("test.csv", f, "text/csv")}, data={"session_id": sid})
        upload = r.json()
        print(f"Upload: {upload.get('status')} - {upload.get('rows')} rows, {upload.get('columns')} cols")

        # Profile
        r = await c.post("/profiling/run", json={"session_id": sid, "file_path": upload.get("file_path", "")})
        prof = r.json()
        pipeline = prof.get("recommended_pipeline", [])
        print(f"Pipeline: {len(pipeline)} steps")
        for s in pipeline:
            print(f"  - {s.get('tool_name')}")

        # Start graph (automated)
        r = await c.post("/graph/start", json={
            "session_id": sid,
            "mode": "automated",
            "profiling_report": prof
        })
        print(f"Start: {r.json()}")

        # Wait and check status
        for i in range(30):
            await asyncio.sleep(3)
            r = await c.get(f"/graph/status/{sid}")
            st = r.json()
            status = st.get("status")
            completed = len(st.get("steps_completed", []))
            remaining = len(st.get("steps_remaining", []))
            err = st.get("error_message")
            print(f"  [{(i+1)*3}s] status={status} completed={completed} remaining={remaining}")
            if err:
                print(f"    ERROR: {err}")
            if status in ("complete", "error"):
                break

        # Final quality
        if status == "complete":
            print(f"  Quality after: {st.get('quality_score_after')}")
        print("Done!")

if __name__ == "__main__":
    asyncio.run(test())
