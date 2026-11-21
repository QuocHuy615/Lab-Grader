// Public HTTP types only: do not import backend/SQL modules into browser code.
export interface ReviewQueue {
  labId: string;
  items: {
    reviewId: string;
    submissionId: string;
    status: "pending" | "in_review";
    submittedAt: string;
  }[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    nextPage: number | null;
  };
}
