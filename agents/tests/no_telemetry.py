"""Imported first by the tests that load CrewAI, so that no test run sends a report."""
import os

NAMES = ("CREWAI_DISABLE_TELEMETRY", "OTEL_SDK_DISABLED")
os.environ["CREWAI_DISABLE_TELEMETRY"] = "true"
os.environ["OTEL_SDK_DISABLED"] = "true"
