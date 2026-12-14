import re
from sklearn.feature_extraction.text import TfidfVectorizer

class GroundedSummarizer:
    """Extracting summarizer that select real sentence directly from input texts"""
    
    def summarize(self, texts: list[str], max_sentences: int = 3) -> dict:
        #To remove any blank or whitespace-only answers
        clean_texts = [t.strip() for t in texts if isinstance(t,str) and t.strip()]

        if not clean_texts:
            return {"summary":"", "highlights": [], "source_count": 0}

    #Breaking each answer into individual sentences
        sentences = []
        for text in clean_texts:
            parts = re.split(r"(?<=[.!?])\s+", text)
            for part in parts:
               if part.strip():
                  sentences.append(part.strip())

    #To make sure we don't ask for more sentence than e actually need
        
        limit = min(max_sentences, len(sentences))

    # To score sentence using Tf-Idf (ignoring common word like " this")
        try:
            vectorizer = TfidfVectorizer(stop_words="english")
            matrix = vectorizer.fit_transform(sentences)
            #Summing the word weight in each row to get the score per sentence
            scores = matrix.sum(axis=1).A1
        except ValueError:
            #Fallback if sentence only had stop words like "It is cool"
            scores = [float(len(s)) for s in sentences]

        #Sorting sentence position from highest score to owest score
        ranking_positions = sorted(
            range(len(sentences)),
            key=lambda i: scores[i],
            reverse=True,
        )

        #Picking the top unique sentence (skiping exact duplicate)
        exact_positions = []
        seen = set()
        for pos in ranking_positions:
            lowered = sentences[pos].lower()
            if lowered not in seen:
               seen.add(lowered)
               exact_positions.append(pos)
            if len(exact_positions) == limit:
               break


    # Putting exact snetences back in their original order so it read naturally
        exact_positions.sort()
        highlights = [sentences[pos] for pos in exact_positions]


        return {
            "summary": " ". join(highlights),
            "highlights": highlights,
            "source_count": len(clean_texts),
        }
    


