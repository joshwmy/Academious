"""Measure where the line for "worth your time" should be, on real papers.

    python scripts/calibrate_mix.py [--write]

Fetches from OpenAlex, encodes with SPECTER2, and prints what each possible line
would keep. Needs the `embed` extra and takes about seven minutes on four cores.
`--write` replaces `src/academious/embeddings/reference.npz`; do that only together
with the numbers in config.py and docs/evaluation.md, because a line means
nothing without the averages it was measured with.

Three groups of recent papers, for twelve topics nobody tuned anything on:

* **on topic**: OpenAlex files them under the topic with a score above 0.95.
* **nearby**: the same subfield, a different topic. The hard case.
* **unrelated**: 2,000 papers drawn at random from everything.

The averages come from half of the random papers and from the benchmark's topics
and a dozen more, none of which is one of the twelve.
"""

from __future__ import annotations

import argparse
import time
from collections.abc import Sequence
from pathlib import Path
from typing import Any

import httpx
import numpy as np

from academious.embeddings.reference import unit
from academious.embeddings.specter2 import Specter2Backend
from academious.embeddings.text import build_embedding_input
from academious.eval.queries import ALL_QUERIES

REFERENCE = Path(__file__).parents[1] / "src/academious/embeddings/reference.npz"
API = "https://api.openalex.org"
RECENT = "type:article|preprint,has_abstract:true,language:en,from_publication_date:{},"
FIELDS = "id,title,abstract_inverted_index,primary_topic"

#: What a reader might type, and the OpenAlex topic that means the same.
TOPICS = {
    "graph neural networks": "Advanced Graph Neural Networks",
    "soil carbon": "Soil Carbon and Nitrogen Dynamics",
    "coral reefs": "Coral and Marine Ecosystems",
    "urban heat": "Urban Heat Island Mitigation",
    "battery materials": "Advancements in Battery Materials",
    "CRISPR gene editing": "CRISPR and Genetic Engineering",
    "children learning to read": "Reading and Literacy Development",
    "monetary policy": "Monetary Policy and Economic Impact",
    "topological insulators": "Topological Materials and Phenomena",
    "reinforcement learning for robots": "Reinforcement Learning in Robotics",
    "Alzheimer's disease": "Alzheimer's disease research and treatments",
    "microplastics": "Microplastics and Plastic Pollution",
}
#: Added to the benchmark's topics for the average, so it is not all computing
#: and medicine.
MORE_TOPICS = (
    "protein design with diffusion models",
    "soil microbiomes and carbon",
    "urban heat and public health",
    "reading comprehension in children",
    "battery electrolytes",
    "coral reef bleaching",
    "monetary policy and inflation",
    "topological insulators",
    "large language models",
    "climate change adaptation",
    "CRISPR base editing",
    "medieval trade networks",
)


def get(path: str, **params: str | int) -> list[dict[str, Any]]:
    for attempt in range(5):
        response = httpx.get(f"{API}/{path}", params=params, timeout=60)
        if response.status_code == 200:
            return list(response.json()["results"])
        time.sleep(2 * (attempt + 1))
    response.raise_for_status()
    return []


def text(work: dict[str, Any]) -> str | None:
    index = work.get("abstract_inverted_index")
    if not index or not work.get("title"):
        return None
    words = sorted((place, word) for word, places in index.items() for place in places)
    return build_embedding_input(work["title"], " ".join(word for _, word in words)).text


def unrelated(since: str) -> list[str]:
    found: dict[str, str] = {}
    for page in range(1, 21):
        for work in get(
            "works",
            filter=RECENT.format(since).rstrip(","),
            sample=2000,
            seed=7,
            page=page,
            per_page=100,
            select=FIELDS,
        ):
            if written := text(work):
                found[work["id"]] = written
    return list(found.values())


def labelled(name: str, since: str) -> tuple[list[str], list[str]]:
    topic = get("topics", search=name, per_page=1)[0]
    topic_id = topic["id"].rsplit("/", 1)[-1]
    subfield = topic["subfield"]["id"].rsplit("/", 1)[-1]
    base = RECENT.format(since)

    def sample(which: str, count: int) -> list[dict[str, Any]]:
        return get(
            "works", filter=base + which, sample=count, seed=3, per_page=count, select=FIELDS
        )

    on = [
        work
        for work in sample(f"primary_topic.id:{topic_id}", 60)
        if (work["primary_topic"].get("score") or 0) > 0.95
    ]
    near = sample(f"primary_topic.subfield.id:{subfield},primary_topic.id:!{topic_id}", 25)
    return [t for t in map(text, on[:30]) if t], [t for t in map(text, near) if t]


def encode(backend: Specter2Backend, texts: Sequence[str]) -> np.ndarray:
    # Similar lengths together, because a batch costs as much as its longest.
    order = sorted(range(len(texts)), key=lambda i: len(texts[i]))
    vectors = np.zeros((len(texts), backend.dimension), dtype=np.float32)
    for start in range(0, len(order), 32):
        batch = order[start : start + 32]
        vectors[batch] = backend.encode_documents([texts[i] for i in batch]).vectors
    return unit(vectors)


def report(title: str, groups: Sequence[tuple[np.ndarray, np.ndarray, np.ndarray]]) -> None:
    print(f"\n{title}\n line  on topic  worst topic  nearby  unrelated per 1,000")
    for line in np.arange(0.20, 0.62, 0.02):
        on, near, far = ([float(np.mean(g[k] >= line)) for g in groups] for k in range(3))
        print(
            f" {line:.2f} {100 * np.mean(on):8.0f}% {100 * min(on):11.0f}% "
            f"{100 * np.mean(near):6.0f}% {1000 * np.mean(far):10.1f}"
        )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--since", default="2026-09-20", help="earliest publication date")
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()

    random = unrelated(args.since)
    by_topic = {phrase: labelled(name, args.since) for phrase, name in TOPICS.items()}
    print(f"{len(random)} unrelated, {sum(len(a) + len(b) for a, b in by_topic.values())} labelled")

    backend = Specter2Backend()
    backend.load()
    others = [query.text for query in ALL_QUERIES] + [t for t in MORE_TOPICS if t not in TOPICS]
    topic_average = unit(np.asarray(backend.encode_queries(others).vectors)).mean(axis=0)
    everything = encode(backend, random)
    half = len(everything) // 2
    paper_average = everything[:half].mean(axis=0)
    if args.write:
        np.savez(
            REFERENCE,
            paper=paper_average.astype(np.float32),
            topic=topic_average.astype(np.float32),
        )
        print(f"wrote {REFERENCE}")

    far = unit(everything[half:] - paper_average)
    phrases = unit(
        unit(np.asarray(backend.encode_queries(list(TOPICS)).vectors)) - topic_average
    )
    topics, papers = [], []
    for phrase, (on_texts, near_texts) in zip(phrases, by_topic.values(), strict=True):
        on = unit(encode(backend, on_texts) - paper_average)
        near = unit(encode(backend, near_texts) - paper_average)
        topics.append((on @ phrase, near @ phrase, far @ phrase))
        others_on = ~np.eye(len(on), dtype=bool)
        papers.append(((on @ on.T)[others_on], (on @ near.T).ravel(), (on @ far.T).ravel()))
    report("A topic in words", topics)
    report("An example paper", papers)


if __name__ == "__main__":
    main()
