# Form-Wizard Code Generation Agent

An experimental Python project that generates a React/JSX form-wizard component from a structured form description. It uses LangChain, a configurable Groq or Google Gemini model, and output guardrails to keep generated UI code within a constrained design system.

## Features

- Generates a `GeneratedUI` React component from a Pydantic `FormContext`
- Supports Groq and Google Gemini providers
- Supports batch and token-streaming pipeline modes
- Adds retry feedback when LLM output fails validation
- Applies pre-call topic checks and post-call output restrictions
- Restricts generated JSX to approved components and Tailwind classes
- Includes a design-system conformance test suite that runs without an API key

## Project Layout

```text
ai agent/
├── .env.example          # Provider and model environment template
├── guardrails.py         # Request and generated-output validation
├── llm_providers.py      # Groq and Gemini provider configuration
├── pipeline.py           # Batch and streaming generation pipeline
├── prompts.py            # System prompt and design-system allowlist
├── schemas.py            # FormContext and FormField models
├── test_design_system.py # Design-system conformance fixtures
└── requirements.txt      # Python dependencies
```

## Requirements

- Python 3.10 or newer
- A Groq API key, Google API key, or access to both
- Network access to the selected LLM provider

## Setup

From the repository root, create and activate a virtual environment:

```powershell
py -m venv .venv
.\\.venv\\Scripts\\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r ".\\ai agent\\requirements.txt"
```

Configure the provider and credentials in your PowerShell session:

```powershell
$env:LLM_PROVIDER = "groq"
$env:GROQ_API_KEY = "your_groq_api_key"
$env:GROQ_MODEL = "openai/gpt-oss-120b"
```

To use Google Gemini instead:

```powershell
$env:LLM_PROVIDER = "google"
$env:GOOGLE_API_KEY = "your_google_api_key"
$env:GOOGLE_MODEL = "gemini-1.5-pro"
```

The provider-specific defaults and example variables are listed in [`ai agent/.env.example`](./ai agent/.env.example).

## Run the Pipeline Smoke Test

From the repository root:

```powershell
cd ".\ai agent"
python pipeline.py
```

This runs a sample form in batch mode.

Run token-streaming mode:

```powershell
python pipeline.py stream
```

## Run the Design-System Tests

The test suite validates known-good and known-bad generated-code fixtures without calling an LLM:

```powershell
cd ".\ai agent"
python test_design_system.py
```

For full per-fixture output:

```powershell
python test_design_system.py --verbose
```

## Programmatic Usage

```python
from pipeline import run_pipeline
from schemas import FormContext

form = FormContext(
    formTitle="Health Intake",
    fields=[
        {
            "name": "age",
            "label": "What is your age?",
            "type": "number",
            "required": True,
        }
    ],
)

result = run_pipeline(form)

if result.success:
    print(result.code)
else:
    print(result.error)
```

The batch result contains `code`, `success`, `error`, and `attempts`. The streaming API, `stream_pipeline()`, yields raw tokens and raises `StreamGuardrailError` if the assembled output is blocked or fails validation.

## Configuration

Pipeline behavior can be changed with environment variables:

| Variable | Default | Purpose |
|---|---:|---|
| `LLM_PROVIDER` | `groq` | Selects `groq` or `google` |
| `GROQ_API_KEY` | unset | Groq authentication |
| `GROQ_MODEL` | `openai/gpt-oss-120b` | Groq model name |
| `GOOGLE_API_KEY` | unset | Google Gemini authentication |
| `GOOGLE_MODEL` | `gemini-1.5-pro` | Gemini model name |
| `PIPELINE_MAX_RETRIES` | `2` | Retries after generation failures |
| `PIPELINE_MAX_TOKENS` | `1024` | Configures the pipeline token setting |
| `GR_MAX_OUTPUT_CHARS` | `8000` | Maximum generated-code length |
| `GR_MIN_OUTPUT_CHARS` | `50` | Minimum generated-code length |
| `GR_MAX_RETURN_STATEMENTS` | `1` | Maximum JSX return statements |

Guardrail keyword lists and additional prompt constraints can also be overridden through the variables documented in [`ai agent/guardrails.py`](./ai agent/guardrails.py).

## Generated Code Constraints

The prompt requires generated output to:

- Define exactly one `GeneratedUI({ schema, values, setValue, onSubmit })` function
- Use only approved JSX components and Tailwind classes
- Avoid imports, exports, inline styles, arbitrary Tailwind values, and arrow-function handlers
- Avoid dangerous globals and APIs such as `fetch`, `eval`, `window`, and `localStorage`
- Render form progress, a Back button, and a Next or Submit button

These constraints are defensive. They are not a sandbox and should not be treated as a replacement for application-level review and validation.