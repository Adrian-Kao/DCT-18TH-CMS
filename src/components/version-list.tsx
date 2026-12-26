import Link from "next/link";
import { Badge, DateText } from "./admin-ui";
import { ReviewActions } from "./review-actions";
import { one } from "@/lib/workspace";
import type { Review, Version } from "@/lib/content";
export function VersionList({
  versions,
  admin,
  leader,
  publishedWorkIds,
}: {
  versions: (Omit<Version, "reviews"> & { reviews: Review | Review[] })[];
  admin: boolean;
  leader: boolean;
  publishedWorkIds: string[];
}) {
  if (!versions.length)
    return (
      <div className="empty-state">
        <h3>還沒有送審版本</h3>
        <p>組長送審後，這裡會保留當時的完整內容快照。</p>
      </div>
    );
  return (
    <div className="version-list">
      {versions.map((v) => {
        const review = one(v.reviews);
        return (
          <article key={v.id} className="panel version-card">
            <div className="section-title">
              <span className="version-number">
                V{String(v.version).padStart(2, "0")}
              </span>
              <div>
                <h2>{v.document.meta.title}</h2>
                <small>
                  <DateText value={v.created_at} />
                </small>
              </div>
              <Badge status={review?.status || "draft"} />
              <Link
                className="button small"
                href={`/admin/preview?version=${v.id}`}
                target="_blank"
              >
                預覽此快照 ↗
              </Link>
            </div>
            {review?.comment && (
              <blockquote className="review-comment">
                {review.comment}
              </blockquote>
            )}
            <ReviewActions
              workId={v.work_id}
              versionId={v.id}
              status={review?.status || "draft"}
              admin={admin}
              leader={leader}
              published={publishedWorkIds.includes(v.work_id)}
            />
          </article>
        );
      })}
    </div>
  );
}
