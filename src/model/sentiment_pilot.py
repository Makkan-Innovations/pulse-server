import csv
from pathlib import Path
from sentiment_model import SentimentAnalyzer

def run_pilot_check(responses : list[str], output_csv : str = "pilot_check_results.csv") -> None:
    #Creating an instance of SentimentAnalyzer to use for predictions
    analyzer = SentimentAnalyzer()

    #Tracking how many responses are classified as negative, neutral, or positive
    counts = {"negative": 0, "neutral": 0, "positive": 0}
    rows_to_save = []

    #Looping through each response to predict its sentiment and update counts
    for idx, text in enumerate(responses, start=1):

        #Cleaning the text to ensure it's a string and stripping whitespace
        cleaned_text = text.strip() 

        #Skipping empty responses to avoid unnecessary predictions
        if not cleaned_text:
            continue

        #Running the prediction using the SentimentAnalyzer
        result = analyzer.predict(cleaned_text)
        label = result["sentiment"]
        score = round(float(result["score"]), 4)

        #Updating the label counts based on the prediction
        counts[label] = counts.get(label, 0) + 1

        #Saving the row data for this response to be written to the CSV later
        rows_to_save.append({
            "id": idx,
            "response": cleaned_text,
            "sentiment": label,
            "score": score,
            #To leave blank for any obvious errors or notes for manual review, if needed and fill in ("yes"/"no")
            "obvious_error": "",
            "notes": "",
        })

        #Printing each result clearly
        print(f"[{idx}]:  {label.upper()}  ({score})  -> {cleaned_text}")

        #Writing all result to a CSV file for further analysis or record-keeping
        with open(output_csv, mode="w", newline="", encoding="utf-8") as file:
            writer = csv.DictWriter(
                file, 
                fieldnames=["id", "response", "sentiment", "score", "obvious_error", "notes"],)
            
            writer.writeheader()
            writer.writerows(rows_to_save)

            #Printing a quick summary of the counts of each sentiment label for the batch of responses
            print("\nSummary of Sentiment Counts:")
            print(f"Total scored: {len(rows_to_save)}")
            print("Counts:", counts)
            print("Saved results to:", Path(output_csv).resolve())
            
if __name__ == "__main__":
    #Sample pilot responses to test the sentiment analysis model
    sample_pilot_responses = [
        "I love this product! It's amazing.",
        "This is the worst experience I've ever had.",
        "It's okay, not great but not terrible either.",
        "I hate it when things don't work as expected.",
        "Meh, it's just average.",
        "Terrible quality, very disappointed.",
        "I'm neutral about this, no strong feelings.",
        "Great value for the price!"
    ]

    #Running the pilot check on the sample responses and saving results to a CSV file
    run_pilot_check(sample_pilot_responses, output_csv="pilot_check_results.csv")


                