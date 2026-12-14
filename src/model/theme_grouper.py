from dataclasses import dataclass  # Used to create a simple data container for each theme group
from typing import Dict, List  # Type hints so readers know what data types are expected

from sklearn.cluster import AgglomerativeClustering  # Groups similar text items into clusters
from sklearn.feature_extraction.text import TfidfVectorizer  # Converts text into word/phrase scores


# Words that should not become the main theme label by themselves
SKIP_LABEL_WORDS = {
    "kept",
    "takes",
    "took",
    "got",
    "bit",
    "long",
    "time",
    "day",
    "thing",
    "things",
    "lot",
    "really",
    "very",
    "much",
    "good",
    "bad",
}


@dataclass
class ThemeGroup:
    label: str  # Short label for the theme, such as "Audio & Slides"
    count: int  # Number of answers inside this theme
    answers: List[str]  # Original answers belonging to this theme


class ThemeGrouper:
    """Groups open-text form answers into themes with short 1-to-2 part labels."""

    def _make_label(self, terms, scores) -> str:
        # Pair each word/phrase with its score and sort from highest score to lowest
        ranked = sorted(zip(terms, scores), key=lambda pair: pair[1], reverse=True)
        picked: List[str] = []  # Stores up to 2 short label parts
        used_words = set()  # Tracks words already used so we do not repeat them

        for term, score in ranked:
            # Stop if remaining words have zero importance in this group
            if score <= 0:
                break

            words = term.split()  # Split multi-word phrases into individual words

            # Skip filler words so labels focus on actual topics
            if all(w.lower() in SKIP_LABEL_WORDS for w in words):
                continue

            # Skip if any word in this candidate was already used
            if set(words) & used_words:
                continue

            picked.append(term.title())  # Capitalize cleanly for display
            used_words.update(words)  # Save words so no duplicate topics appear

            if len(picked) == 2:  # Keep labels short by using at most 2 items
                break

        # Return a safe default label if no clear topic words were found
        return " & ".join(picked) if picked else "General Feedback"

    def group(self, texts: List[str], max_themes: int = 5) -> Dict[str, object]:
        # Remove empty or whitespace-only entries
        cleaned = [t.strip() for t in texts if isinstance(t, str) and t.strip()]

        # Return empty output if no valid answers were given
        if not cleaned:
            return {"themes": [], "total_answers": 0, "theme_count": 0}

        # If there is only 1 answer or max_themes is 1, return a single theme group
        if len(cleaned) == 1 or max_themes <= 1:
            return {
                "themes": [{"label": "General Feedback", "count": len(cleaned), "answers": cleaned}],
                "total_answers": len(cleaned),
                "theme_count": 1,
            }

        # Turn answers into TF-IDF numbers using single words and 2-word phrases
        vectorizer = TfidfVectorizer(stop_words="english", ngram_range=(1, 2))
        matrix = vectorizer.fit_transform(cleaned)  # Build the text-to-number table

        # If no usable words remain after removing English stop words, fall back to one group
        if matrix.shape[1] == 0:
            return {
                "themes": [{"label": "General Feedback", "count": len(cleaned), "answers": cleaned}],
                "total_answers": len(cleaned),
                "theme_count": 1,
            }

        dense = matrix.toarray()  # Convert to a standard array for clustering
        n_clusters = min(max_themes, len(cleaned))  # Never create more groups than answers

        # Cluster answers based on cosine distance (how similar their word patterns are)
        model = AgglomerativeClustering(n_clusters=n_clusters, metric="cosine", linkage="average")
        labels = model.fit_predict(dense)  # Assign each answer a cluster number
        terms = vectorizer.get_feature_names_out()  # Get the word/phrase names

        groups: List[ThemeGroup] = []
        for cluster_id in sorted(set(labels)):
            # Get indexes of answers in this cluster
            indexes = [i for i, cid in enumerate(labels) if cid == cluster_id]
            # Average the scores of answers in this cluster to find its top keywords
            avg_scores = dense[indexes].mean(axis=0)
            label = self._make_label(terms, avg_scores)
            members = [cleaned[i] for i in indexes]
            groups.append(ThemeGroup(label=label, count=len(members), answers=members))

        # Put the largest theme groups first
        groups.sort(key=lambda g: g.count, reverse=True)

        return {
            "themes": [{"label": g.label, "count": g.count, "answers": g.answers} for g in groups],
            "total_answers": len(cleaned),
            "theme_count": len(groups),
        }