import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider";

interface ClassInfo {
  id: string;
  name: string;
  code: string;
  semester: string;
  ta: string;
  taName: string;
  studentsCount: number;
  activeLabs: number;
  status: "active" | "archived";
  description: string;
}

const mockClasses: ClassInfo[] = [
  {
    id: "class-pa3-a",
    name: "Lập trình C++ Nâng cao & Cấu trúc dữ liệu",
    code: "CSC13114.01",
    semester: "Học kỳ 1 • 2026–2027",
    ta: "ta1@leetkob.test",
    taName: "Trần Anh Tuấn (TA 1)",
    studentsCount: 48,
    activeLabs: 3,
    status: "active",
    description:
      "Lớp lý thuyết & thực hành chuyên sâu về con trỏ, giải thuật sắp xếp, phân tích độ phức tạp và hướng đối tượng C++17.",
  },
  {
    id: "class-pa3-b",
    name: "Thuật toán & Kiểm thử Mã nguồn C++",
    code: "CSC13114.02",
    semester: "Học kỳ 1 • 2026–2027",
    ta: "ta2@leetkob.test",
    taName: "Lê Hoàng Yến (TA 2)",
    studentsCount: 42,
    activeLabs: 2,
    status: "active",
    description:
      "Trọng tâm về tối ưu bộ nhớ, giải thuật đệ quy, cây nhị phân và các kỹ thuật tránh rò rỉ tài nguyên hệ thống.",
  },
];

export function ClassesPage() {
  const { session } = useAuth();
  const userRole = session?.user.role;
  const userClasses = session?.user.classIds ?? [];

  return (
    <div className="classes-dashboard">
      <header className="page-header">
        <div className="header-badge-row">
          <span className="eyebrow">HỌC KỲ HIỆN TẠI</span>
          <span className="badge-pill">Năm học 2026–2027</span>
        </div>
        <h1>Quản lý Lớp học & Phân công</h1>
        <p className="page-description">
          Theo dõi danh sách các lớp học phần, phân công trợ giảng (TA) phụ
          trách và danh mục các bài thực hành đang mở.
        </p>
      </header>

      {/* Stats bar */}
      <div className="classes-metric-grid">
        <div className="metric-box">
          <div className="metric-icon-wrap emerald">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          </div>
          <div className="metric-data">
            <span className="metric-number">2</span>
            <span className="metric-label">Lớp học phần</span>
          </div>
        </div>

        <div className="metric-box">
          <div className="metric-icon-wrap amber">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z" />
              <path d="M6 6h10M6 10h10" />
            </svg>
          </div>
          <div className="metric-data">
            <span className="metric-number">5</span>
            <span className="metric-label">Bài lab đang mở</span>
          </div>
        </div>

        <div className="metric-box">
          <div className="metric-icon-wrap blue">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="12" cy="8" r="5" />
              <path d="M20 21a8 8 0 1 0-16 0" />
            </svg>
          </div>
          <div className="metric-data">
            <span className="metric-number">90</span>
            <span className="metric-label">Sinh viên ghi danh</span>
          </div>
        </div>

        <div className="metric-box">
          <div className="metric-icon-wrap purple">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
            </svg>
          </div>
          <div className="metric-data">
            <span className="metric-number">100%</span>
            <span className="metric-label">Sandbox C++17</span>
          </div>
        </div>
      </div>

      {/* Class List */}
      <section className="class-cards-section">
        <div className="section-toolbar">
          <h2>Danh sách lớp học</h2>
          {userRole === "admin" && (
            <button
              className="btn btn-primary btn-sm"
              type="button"
              onClick={() =>
                alert(
                  "Tính năng tạo lớp dành cho Quản trị viên hệ thống qua CLI/API.",
                )
              }
            >
              + Tạo lớp mới
            </button>
          )}
        </div>

        <div className="class-cards-grid">
          {mockClasses.map((item) => {
            const isAssigned = userClasses.includes(item.id);
            return (
              <div
                key={item.id}
                className={`class-card ${isAssigned ? "is-assigned" : ""}`}
              >
                <div className="class-card-header">
                  <div>
                    <span className="class-code">{item.code}</span>
                    <h3 className="class-name">{item.name}</h3>
                  </div>
                  <span className="class-id-badge font-mono">{item.id}</span>
                </div>

                <p className="class-desc">{item.description}</p>

                <div className="class-meta-list">
                  <div className="class-meta-item">
                    <span className="meta-icon">
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <circle cx="12" cy="12" r="10" />
                        <polyline points="12 6 12 12 16 14" />
                      </svg>
                    </span>
                    <span>{item.semester}</span>
                  </div>

                  <div className="class-meta-item">
                    <span className="meta-icon">
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                    </span>
                    <span>
                      TA phụ trách: <strong>{item.taName}</strong>
                    </span>
                  </div>

                  <div className="class-meta-item">
                    <span className="meta-icon">
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                        <circle cx="9" cy="7" r="4" />
                      </svg>
                    </span>
                    <span>
                      {item.studentsCount} sinh viên • {item.activeLabs} bài lab
                    </span>
                  </div>
                </div>

                <div className="class-card-footer">
                  {isAssigned && (
                    <span className="assigned-pill">
                      <span className="dot active" />
                      {userRole === "ta" ? "Bạn là TA lớp này" : "Lớp của bạn"}
                    </span>
                  )}
                  <div className="class-actions">
                    {userRole === "ta" && isAssigned && (
                      <Link to="/labs" className="btn btn-primary btn-sm">
                        + Tạo bài lab
                      </Link>
                    )}
                    <Link
                      to={`/submissions?classId=${item.id}`}
                      className="btn btn-outline btn-sm"
                    >
                      Nộp bài lab →
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Role explanation */}
      <section className="class-info-banner">
        <div className="info-icon">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="16" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12.01" y2="8" />
          </svg>
        </div>
        <div className="info-body">
          <h4>Quy tắc phân quyền lớp học</h4>
          <p>
            * <strong>Trợ giảng (TA)</strong> chỉ có quyền tạo đề bài và duyệt
            hàng chờ chấm trong các lớp được phân công trực tiếp.
            <br />* <strong>Sinh viên</strong> có thể nộp bài giải C++ vào các
            lớp học phần tương ứng qua mã lab (<code>lab-...</code>).
          </p>
        </div>
      </section>
    </div>
  );
}
