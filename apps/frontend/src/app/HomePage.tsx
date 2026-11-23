import { Link } from "react-router-dom";

const features = [
  {
    to: "/classes",
    title: "Lớp học",
    text: "Quản lý lớp và phân công trợ giảng.",
  },
  {
    to: "/labs",
    title: "Bài lab",
    text: "Đề bài, bộ test và các ràng buộc do TA đặt.",
  },
  {
    to: "/submissions",
    title: "Bài nộp",
    text: "Nộp code C++ và theo dõi kết quả chạy test.",
  },
  {
    to: "/reviews",
    title: "Hàng chờ duyệt",
    text: "Xem xét verdict và bằng chứng trước khi công bố điểm.",
  },
];

export function HomePage() {
  return (
    <>
      <header className="page-header">
        <span className="eyebrow">LeeTKOB / Tổng quan</span>
        <h1>
          Mỗi bài lab,
          <br />
          một quy trình rõ ràng.
        </h1>
        <p>Từ đề bài đến kết quả được trợ giảng xác nhận.</p>
      </header>
      <section className="notice" aria-label="Trạng thái phiên bản">
        <strong>Đăng nhập và tạo lab</strong>
        <p>
          TA đã có thể đăng nhập và tạo lab trong lớp được phân công. Luồng nộp
          bài, chấm sandbox và công bố điểm đang được xây dựng.
        </p>
      </section>
      <section className="feature-grid" aria-label="Các chức năng">
        {features.map((feature, index) => (
          <Link className="feature-card" key={feature.to} to={feature.to}>
            <span className="feature-number">0{index + 1}</span>
            <h2>{feature.title}</h2>
            <p>{feature.text}</p>
            <span className="card-link">Xem mục này →</span>
          </Link>
        ))}
      </section>
    </>
  );
}
