import { Link } from "react-router-dom";

export function FeaturePage({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <>
      <header className="page-header">
        <span className="eyebrow">LeeTKOB / Bản khung</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </header>
      <section className="notice">
        <strong>Chức năng đang được xây dựng</strong>
        <p>Trang này chưa kết nối với dữ liệu nghiệp vụ.</p>
        <Link to="/">Về tổng quan →</Link>
      </section>
    </>
  );
}
