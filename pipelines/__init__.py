"""BharatScreen screening pipeline.

Deterministic, dependency-light modules shared by the local API and the AWS Lambdas.
Safety contract: see SAFETY.md. No module here may call an LLM to produce a score.
"""

__version__ = "0.1.0"
