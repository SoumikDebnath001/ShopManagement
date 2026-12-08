export type Role = 'admin' | 'employee';

export type Admin = {
  _id: string;
  username: string;
  createdAt: string;
  updatedAt: string;
};

export type Employee = {
  _id: string;
  username: string;
  email: string;
  phone: string;
  createdBy: string;
  /** false when the admin has revoked access. Missing on older records = active. */
  isActive?: boolean;
  createdAt: string;
  updatedAt: string;
};

export type User = Admin | Employee;

export type Session = {
  role: Role;
  user: User;
};

export type SessionResponse = {
  message: string;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  role: Role;
  user: User;
};

export type NewEmployee = {
  username: string;
  password: string;
  email: string;
  phone: string;
};

/** Fields the admin can change. An empty password means "keep the current one". */
export type EmployeeUpdate = Partial<NewEmployee>;

export type Note = {
  _id: string;
  text: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
};
