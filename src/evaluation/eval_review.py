import pandas as pd
from datasets import load_dataset

#1. Loading the dataset using load_dataset function from the datasets library. The dataset being loaded is "cardiffnlp/tweet-eval" with the "sentiment" configuration.
dataset = load_dataset("cardiffnlp/tweet_eval", "sentiment", split="test[:100]")


#2. Creating a dictionary called "label_map" that maps numerical labels (0, 1, 2) to their corresponding sentiment labels ("Negative", "Neutral", "Positive"). 
label_map = {
    0: "Negative",
    1: "Neutral",
    2: "Positive"
}

#3. Converting the loaded dataset into a pandas DataFrame for easier manipulation and analysis.

df = pd.DataFrame(
    {
        "id": range(1, len(dataset) + 1),
    "text": dataset["text"],
    "true_label": [label_map[lbl] for lbl in dataset["label"]],
    "reviewer_check": [None] * len(dataset)  # Placeholder for reviewer check column
    }
)



#4. Saving the DataFrame to a CSV file named "eval_100_samples.csv" without including the index column.
df.to_csv("eval_100_samples.csv", index=False)
print("Saved 100 samples to eval_100_samples.csv")



