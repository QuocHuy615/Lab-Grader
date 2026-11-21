export interface Review {
  reviewId: string;
  labId: string;
  submissionId: string;
  status: "pending" | "in_review" | "completed";
  submittedAt: string;
}

export interface ReviewQueueQuery {
  page: number;
  pageSize: number;
}

export interface ReviewQueue {
  labId: string;
  items: (Pick<Review, "reviewId" | "submissionId" | "submittedAt"> & {
    status: "pending" | "in_review";
  })[];
  pagination: ReviewQueueQuery & { total: number; nextPage: number | null };
}
