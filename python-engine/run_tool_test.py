from tools import profiling
import sys
sid = '28df6883-700d-4b67-a23f-a83b8ad29511'
print('cwd')
import os
print(os.getcwd())
print('calling get_basic_info')
try:
    r = profiling.get_basic_info.invoke({'session_id': sid})
    print('RESULT:', type(r), r)
except Exception as e:
    import traceback
    traceback.print_exc()
    sys.exit(1)
