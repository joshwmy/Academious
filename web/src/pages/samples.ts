/** Real papers, used on the landing page as an example of a mix. */

export interface Sample {
  title: string;
  sentence: string;
  source: string;
  /** Empty for the one from outside. */
  topic: string;
}

export const SAMPLES: readonly Sample[] = [
  {
    title: "Neural Message Passing on Structural Interaction Graphs for Fully-Inductive Graph Neural Networks",
    sentence: "A central obstacle in building graph foundation models is the input heterogeneity in terms of feature space dimensionality, semantics, and structure.",
    source: "arXiv, 13 Aug 2026",
    topic: "graph neural networks",
  },
  {
    title: "Selection bias in microbial mutation accumulation studies and the impact of colony growth",
    sentence: "In microbial mutation-accumulation (MA) studies, it is widely thought that natural selection is silenced by repeated single-cell bottlenecks.",
    source: "bioRxiv, 22 Aug 2026",
    topic: "microbial genomics",
  },
  {
    title: "Exploring Oversmoothing with Householder Matrices",
    sentence: "Deep graph neural networks (GNNs) suffer from oversmoothing, a progressive collapse of node representation towards a low information subspace as network depth increases because the normalized graph propagation operator is repeatedly applied directly to the hidden representations.",
    source: "arXiv, 12 Aug 2026",
    topic: "graph neural networks",
  },
  {
    title: "Detecting and typing Chlamydia trachomatis strains in metagenomes using the MetaChlam pipeline",
    sentence: "The Gram negative bacteria Chlamydia trachomatis (Ct), an obligate intracellular human pathogen, is a predominant cause of sexually transmitted infections and ocular trachoma globally, exerting a significant impact on public health.",
    source: "bioRxiv, 22 Aug 2026",
    topic: "microbial genomics",
  },
  {
    title: "Difference-of-Convex Regularization for Graph Learning by Differentiable Programming",
    sentence: "Laplacian-regularized minimization is fundamental in signal processing and machine learning, but is limited by the dense and ill-conditioned nature of the graph Laplacian pseudoinverse.",
    source: "arXiv, 13 Aug 2026",
    topic: "graph neural networks",
  },
  {
    title: "Nationwide multi-omics profiling of Japanese jack mackerel reveals geographic gut microbiome structuring despite host panmixia",
    sentence: "Host genetic markers often fail to resolve regional origins in highly connected or panmictic marine species.",
    source: "bioRxiv, 22 Aug 2026",
    topic: "",
  },
];
