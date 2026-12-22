"""All ORM models. Importing this module registers every table on Base.metadata."""

from academious.db.base import Base
from academious.db.models.account import (
    AccessToken,
    RankerWeight,
    RecommendationEvent,
    SavedPaper,
    User,
    UserResearchProfile,
)
from academious.db.models.embedding import EMBEDDING_DIM, PaperEmbedding
from academious.db.models.mix import Mix, MixEmailState, MixPaper, MixProgress
from academious.db.models.ops import (
    IngestionRun,
    Job,
    JobStatus,
    RunStatus,
    SourceCursor,
)
from academious.db.models.paper import (
    FullTextStatus,
    Paper,
    PaperIdentifier,
    PaperMerge,
    PaperRelation,
    RelationType,
    RetractionStatus,
)
from academious.db.models.support import (
    HostType,
    OaLocation,
    OaVersion,
    RetractionRecord,
    SourceRecord,
    Venue,
)

__all__ = [
    "EMBEDDING_DIM",
    "Base",
    "AccessToken",
    "FullTextStatus",
    "HostType",
    "IngestionRun",
    "Job",
    "JobStatus",
    "Mix",
    "MixEmailState",
    "MixPaper",
    "MixProgress",
    "OaLocation",
    "OaVersion",
    "Paper",
    "PaperEmbedding",
    "PaperIdentifier",
    "PaperMerge",
    "PaperRelation",
    "RelationType",
    "RetractionRecord",
    "RetractionStatus",
    "RunStatus",
    "RankerWeight",
    "RecommendationEvent",
    "SavedPaper",
    "SourceCursor",
    "SourceRecord",
    "User",
    "UserResearchProfile",
    "Venue",
]
