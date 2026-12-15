import {
  ClassStudentError,
  type ClassStudent,
  type ClassStudentStore,
} from "./class-student.types.js";

function publicStudent(value: ClassStudent): ClassStudent {
  return {
    userId: value.userId,
    email: value.email,
    ...(value.userCode !== undefined ? { userCode: value.userCode } : {}),
    ...(value.fullName !== undefined ? { fullName: value.fullName } : {}),
    joinedAt: value.joinedAt,
  };
}

export function createClassStudentService(
  store: ClassStudentStore | undefined,
) {
  function persistence() {
    if (!store) throw new ClassStudentError("service-unavailable");
    return store;
  }
  return {
    assertCanManage: (classId: string, actorId: string) =>
      persistence().assertCanManage(classId, actorId),
    async list(classId: string, actorId: string, after?: string) {
      const page = await persistence().list(classId, actorId, after);
      return {
        items: page.items.map(publicStudent),
        nextCursor: page.nextCursor,
      };
    },

    async add(classId: string, actorId: string, email: string) {
      const result = await persistence().add(classId, actorId, email);
      return {
        classId: result.classId,
        student: publicStudent(result.student),
        added: result.added,
      };
    },
  };
}

export type ClassStudentService = ReturnType<typeof createClassStudentService>;
