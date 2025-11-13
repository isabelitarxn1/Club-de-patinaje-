
export interface Student {
  id: string;
  name: string;
  photoUrl: string;
  enrollmentDate: string; // ISO string YYYY-MM-DD
  phone: string;
  dob: string; // date of birth
  guardian?: string;
  guardianPhone?: string;
  idDocument: string;
  memberships: Membership[];
  attendance: AttendanceRecord[];
}

export interface Membership {
  id: string;
  startDate: string; // ISO string YYYY-MM-DD
  endDate: string; // ISO string YYYY-MM-DD
  status?: 'active' | 'frozen';
  freezeHistory?: { freezeDate: string; unfreezeDate?: string }[];
}

export interface AttendanceRecord {
  date: string; // ISO string YYYY-MM-DD
  status: 'present' | 'absent' | 'makeup';
}

export enum View {
  Dashboard,
  Students,
  Attendance,
  StudentDetail,
}