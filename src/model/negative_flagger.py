from typing import Any, Callable, Dict, List  # Type hints for lists, dictionaries, and functions


class NegativeFlagger:
    """Flags strongly negative feedback when sentiment is negative and score meets the cutoff."""

    def __init__(self, threshold: float = 0.85) -> None:
        self.threshold = threshold  # Minimum score required to count as strongly negative (default 0.85)

    def check_one(
        self,
        text: str,  # Original feedback text
        prediction: Dict[str, Any],  # Sentiment output like {"sentiment": "negative", "score": 0.91}
        threshold: float | None = None,  # Optional per-request score cutoff
    ) -> Dict[str, Any]:
        cutoff = self.threshold if threshold is None else threshold  # Pick custom cutoff if given, else default
        sentiment = str(prediction.get("sentiment", "neutral")).strip().lower()  # Normalize sentiment label
        score = float(prediction.get("score", 0.0))  # Convert score safely to a float

        is_flagged = (sentiment == "negative") and (score >= cutoff)  # True only for strong negative feedback

        # Flag only when sentiment is negative AND score meets or exceeds the cutoff
        is_flagged = sentiment == "negative" and score >= cutoff

        # Assign a clear severity level for downstream dashboards
        if is_flagged:
            severity = "high"  # Strongly negative feedback needing attention
            reason = f"Negative sentiment confidence ({score:.2f}) >= threshold ({cutoff:.2f})"
        elif sentiment == "negative":
            severity = "moderate"  # Negative, but below the strong-flag cutoff
            reason = f"Negative sentiment confidence ({score:.2f}) < threshold ({cutoff:.2f})"
        else:
            severity = "none"  # Positive or neutral feedback
            reason = "Not negative feedback"

        # Return original text, sentiment details, and flag metadata
        return {
            "text": text,
            "sentiment": sentiment,
            "score": round(score, 4),
            "flagged": is_flagged,
            "severity": severity,
            "reason": reason,
        }

    def flag_texts(
        self,
        texts: List[str],
        predict_batch_fn: Callable[[List[str]], List[Dict[str, Any]]],
        threshold: float | None = None,
    ) -> Dict[str, Any]:
        cutoff = self.threshold if threshold is None else threshold

        # Keep non-empty text strings while preserving order
        cleaned = [t.strip() for t in texts if isinstance(t, str) and t.strip()]

        # Return empty summary when no valid texts are supplied
        if not cleaned:
            return {
                "results": [],
                "flagged_items": [],
                "total_count": 0,
                "flagged_count": 0,
                "threshold": cutoff,
            }
            
            
        predictions = predict_batch_fn(cleaned)  # Get sentiment + score for each text
        results = [
            self.check_one(text=txt, prediction=pred, threshold=threshold)  # Evaluate each item
            for txt, pred in zip(cleaned, predictions)  # Pair each text with its prediction
        ]
        flagged_items = [item for item in results if item["flagged"]]  # Filter down to strongly negative items

        return {
            "results": results,  # Full list with flagged true/false on each item
            "flagged_items": flagged_items,  # Shortcut list of only strongly negative feedback
            "total_count": len(results),  # Total items evaluated
            "flagged_count": len(flagged_items),  # Count of strongly negative items
            "threshold": cutoff, #Active cutoff used
        }