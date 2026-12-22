"""Past-paper parser: answer keys and GATE question papers to records. No model, no database, no network."""


class PyqError(ValueError):
    """The file does not read as expected. Nothing is guessed."""
