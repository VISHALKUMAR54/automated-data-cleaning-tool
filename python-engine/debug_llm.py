from main import get_active_llm, _generate_summary_prompt
from langchain_core.messages import SystemMessage, HumanMessage

report = {'basic_info': {'rows': 1000}, 'missing_values': {'per_column': {'a': 10}}}

system_prompt = (
    'You are a data quality expert. You must respond in STRICT JSON format. Do NOT wrap your output in markdown blocks. '
    'Your response must exactly match this JSON schema:\n'
    '{\n'
    '  "summary": "A plain English summary (3-5 sentences) for a non-technical user.",\n'
    '  "overall_confidence": "High",\n'
    '  "recommended_pipeline": [\n'
    '    {\n'
    '      "tool_name": "name of the cleaning tool to use",\n'
    '      "parameters": {"param1": "value"},\n'
    '      "reason": "Why this tool is needed",\n'
    '      "confidence": 95,\n'
    '      "order": 1\n'
    '    }\n'
    '  ]\n'
    '}'
)
llm = get_active_llm()
res = llm.invoke([SystemMessage(content=system_prompt), HumanMessage(content=_generate_summary_prompt(report))])
print(res.content)
