import time
from sentiment_model import SentimentAnalyzer


def run_benchmark(num_items: int= 200, batch_size: int =16) -> None:
    # Load model once before timing so we measure scoring speed, not startup download/load
    analyzer = SentimentAnalyzer()

    # Create 200 sample answers by repeating realistic short feedback strings
    samples_texts = [
        "The event was super helpful and well organized.",
        "It was okay, nothing stood out much.",
        "The form lagged and I couldn't submit at first.",
        "Clear explanations and great pace overall.",
    ]
    texts = [samples_texts[i % len(samples_texts)] for i in range(200)]

    # Measure only the 200-item batch prediction call
    start = time.perf_counter()
    preds = analyzer.predict_list(texts, batch_size=batch_size)
    elapsed = time.perf_counter() - start

    print(f"Total items: {len(preds)}")
    print(f"Batch size : {batch_size}")
    print(f"Elapsed time: {elapsed:.2f}s")
    print(f"Under 10s AC?: {elapsed < 10.0}")


if __name__ == "__main__":
    run_benchmark(num_items= 200, batch_size=16)