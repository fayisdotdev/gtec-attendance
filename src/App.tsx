import {
  Activity,
  ArrowDownToLine,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Clock3,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { createClient, type User } from "@supabase/supabase-js";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

type AttendanceStatus = "present" | "late" | "absent" | "excused";
type AttendanceValue = AttendanceStatus | "unmarked";
type Screen = "overview" | "attendance" | "students" | "classes" | "staff";

interface Classroom {
  id: string;
  code: string;
  name: string;
  section: string;
}

interface Student {
  id: string;
  number: string;
  name: string;
  email: string;
  classId: string;
}

interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: "admin" | "staff";
}

interface Profile {
  id: string;
  organizationId: string;
  name: string;
  email: string;
  role: "admin" | "staff";
}

interface WorkspaceData {
  classes: Classroom[];
  students: Student[];
  attendance: Partial<Record<string, AttendanceStatus>>;
  staff: StaffMember[];
  profile: Profile;
}

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey)
    : null;
const hasPartialSupabaseConfig = Boolean(supabaseUrl) !== Boolean(supabaseAnonKey);

const today = localDateString(new Date());
const attendanceStorageKey = "gtec-attendance-records-v1";
const studentStorageKey = "gtec-attendance-students-v1";
const classStorageKey = "gtec-attendance-classes-v1";

const defaultClasses: Classroom[] = [
  { id: "class-a", code: "ICT-1A", name: "Information technology", section: "Year 1 A" },
  { id: "class-b", code: "ICT-2B", name: "Information technology", section: "Year 2 B" },
  { id: "class-c", code: "BUS-1A", name: "Business studies", section: "Year 1 A" },
];

const defaultStudents: Student[] = [
  { id: "student-01", number: "GTEC-1042", name: "Amara Mensah", email: "amara.mensah@example.com", classId: "class-a" },
  { id: "student-02", number: "GTEC-1078", name: "Kojo Asante", email: "kojo.asante@example.com", classId: "class-a" },
  { id: "student-03", number: "GTEC-1126", name: "Akosua Owusu", email: "akosua.owusu@example.com", classId: "class-a" },
  { id: "student-04", number: "GTEC-2091", name: "Yaw Boateng", email: "yaw.boateng@example.com", classId: "class-b" },
  { id: "student-05", number: "GTEC-2134", name: "Abena Osei", email: "abena.osei@example.com", classId: "class-b" },
  { id: "student-06", number: "GTEC-3017", name: "Nana Adjei", email: "nana.adjei@example.com", classId: "class-c" },
  { id: "student-07", number: "GTEC-3048", name: "Esi Addo", email: "esi.addo@example.com", classId: "class-c" },
  { id: "student-08", number: "GTEC-3065", name: "Kofi Agyeman", email: "kofi.agyeman@example.com", classId: "class-c" },
];

const defaultAttendance: Partial<Record<string, AttendanceStatus>> = {
  "student-01": "present",
  "student-02": "late",
  "student-03": "present",
  "student-04": "absent",
  "student-05": "present",
  "student-06": "present",
  "student-07": "excused",
};

const defaultStaff: StaffMember[] = [
  { id: "staff-admin", name: "GTEC administrator", email: "admin@gtec.example.com", role: "admin" },
  { id: "staff-01", name: "Demo staff member", email: "staff@gtec.example.com", role: "staff" },
];

const navItems: { id: Screen; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "attendance", label: "Attendance", icon: CheckCheck },
  { id: "students", label: "Students", icon: Users },
  { id: "classes", label: "Classes", icon: BookOpen },
  { id: "staff", label: "Staff access", icon: ShieldCheck },
];

const pageCopy: Record<Screen, { title: string; description: string }> = {
  overview: {
    title: "Attendance overview",
    description: "A clear view of today’s class registers.",
  },
  attendance: {
    title: "Attendance register",
    description: "Review and update attendance by student.",
  },
  students: {
    title: "Student directory",
    description: "Keep student records and class assignments up to date.",
  },
  classes: {
    title: "Classes",
    description: "See each class and its current register.",
  },
  staff: {
    title: "Staff access",
    description: "Invite staff and manage access to the GTEC workspace.",
  },
};

function localDateString(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getStoredObject<T>(key: string, fallback: T): T {
  try {
    const stored = localStorage.getItem(key);
    return stored ? (JSON.parse(stored) as T) : fallback;
  } catch {
    return fallback;
  }
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Try again.";
}

function getScreenFromUrl(): Screen {
  const value = new URLSearchParams(window.location.search).get("view");
  return navItems.some((item) => item.id === value) ? (value as Screen) : "overview";
}

function getUrlFilter(key: string, fallback: string) {
  return new URLSearchParams(window.location.search).get(key) ?? fallback;
}

function getUrlDate() {
  const value = getUrlFilter("date", today);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : today;
}

function statusLabel(status: AttendanceValue) {
  return status === "unmarked" ? "Not marked" : status.charAt(0).toUpperCase() + status.slice(1);
}

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function isAttendanceStatus(value: string): value is AttendanceStatus {
  return ["present", "late", "absent", "excused"].includes(value);
}

async function loadSupabaseWorkspace(user: User, date: string): Promise<WorkspaceData> {
  if (!supabase) throw new Error("Supabase is not configured.");

  const [profileResult, classesResult, studentsResult, sessionsResult, staffResult] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id, organization_id, full_name, email, role")
        .eq("id", user.id)
        .single(),
      supabase
        .from("classes")
        .select("id, class_code, name, section")
        .order("class_code"),
      supabase
        .from("students")
        .select("id, student_number, full_name, email, class_id")
        .order("full_name"),
      supabase
        .from("attendance_sessions")
        .select("id, class_id")
        .eq("session_date", date),
      supabase
        .from("profiles")
        .select("id, full_name, email, role")
        .order("full_name"),
    ]);

  const firstError = [
    profileResult.error,
    classesResult.error,
    studentsResult.error,
    sessionsResult.error,
    staffResult.error,
  ].find(Boolean);
  if (firstError) throw firstError;

  const sessions = sessionsResult.data ?? [];
  let attendance: Partial<Record<string, AttendanceStatus>> = {};
  if (sessions.length > 0) {
    const recordsResult = await supabase
      .from("attendance_records")
      .select("student_id, status")
      .in(
        "session_id",
        sessions.map((session) => session.id),
      );
    if (recordsResult.error) throw recordsResult.error;
    attendance = Object.fromEntries(
      (recordsResult.data ?? [])
        .filter((record) => isAttendanceStatus(record.status))
        .map((record) => [record.student_id, record.status as AttendanceStatus]),
    );
  }

  const profile = profileResult.data;
  if (!profile) throw new Error("Your GTEC profile could not be found.");
  if (profile.role !== "admin" && profile.role !== "staff") {
    throw new Error("Your GTEC profile does not have a staff role. Ask an administrator to review access.");
  }

  return {
    profile: {
      id: profile.id,
      organizationId: profile.organization_id,
      name: profile.full_name || profile.email,
      email: profile.email,
      role: profile.role,
    },
    classes: (classesResult.data ?? []).map((item) => ({
      id: item.id,
      code: item.class_code,
      name: item.name,
      section: item.section,
    })),
    students: (studentsResult.data ?? []).map((item) => ({
      id: item.id,
      number: item.student_number,
      name: item.full_name,
      email: item.email ?? "",
      classId: item.class_id ?? "",
    })),
    attendance,
    staff: (staffResult.data ?? [])
      .filter((item) => item.role === "admin" || item.role === "staff")
      .map((item) => ({
        id: item.id,
        name: item.full_name || item.email,
        email: item.email,
        role: item.role,
      })),
  };
}

function App() {
  const [screen, setScreen] = useState<Screen>(getScreenFromUrl);
  const [date, setDate] = useState(getUrlDate);
  const [selectedClass, setSelectedClass] = useState(() => getUrlFilter("class", "all"));
  const [search, setSearch] = useState(() => getUrlFilter("q", ""));
  const [statusFilter, setStatusFilter] = useState(() => getUrlFilter("status", "all"));
  const [classes, setClasses] = useState<Classroom[]>(() =>
    getStoredObject(classStorageKey, defaultClasses),
  );
  const [students, setStudents] = useState<Student[]>(() =>
    getStoredObject(studentStorageKey, defaultStudents),
  );
  const [attendanceByDate, setAttendanceByDate] = useState<Record<string, Partial<Record<string, AttendanceStatus>>>>(() =>
    getStoredObject(attendanceStorageKey, { [today]: defaultAttendance }),
  );
  const [staff, setStaff] = useState<StaffMember[]>(defaultStaff);
  const [profile, setProfile] = useState<Profile>({
    id: "demo-admin",
    organizationId: "demo-gtec",
    name: "GTEC administrator",
    email: "admin@gtec.example.com",
    role: "admin",
  });
  const [user, setUser] = useState<User | null>(null);
  const [recoveryRequired, setRecoveryRequired] = useState(false);
  const [authLoading, setAuthLoading] = useState(Boolean(supabase));
  const [authBusy, setAuthBusy] = useState(false);
  const [passwordUpdateBusy, setPasswordUpdateBusy] = useState(false);
  const [passwordUpdateError, setPasswordUpdateError] = useState("");
  const [passwordUpdateNotice, setPasswordUpdateNotice] = useState("");
  const [authMode, setAuthMode] = useState<"sign-in" | "reset">("sign-in");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authNotice, setAuthNotice] = useState("");
  const [authError, setAuthError] = useState("");
  const [loading, setLoading] = useState(Boolean(supabase));
  const [busyRows, setBusyRows] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(hasPartialSupabaseConfig ? "Add both Supabase values to your environment file, then restart Vite." : "");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [studentOpen, setStudentOpen] = useState(false);
  const [classOpen, setClassOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.matchMedia("(max-width: 700px)").matches);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const demoMode = !supabase;
  const isAdmin = demoMode || profile.role === "admin";
  const attendance: Partial<Record<string, AttendanceStatus>> = attendanceByDate[date] ?? {};

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      setLoading(false);
      return;
    }

    let active = true;
    supabase.auth
      .getSession()
      .then(({ data, error: sessionError }) => {
        if (!active) return;
        if (sessionError) setAuthError(sessionError.message);
        setUser(data.session?.user ?? null);
        setAuthLoading(false);
      })
      .catch((sessionError: unknown) => {
        if (!active) return;
        setAuthError(errorMessage(sessionError));
        setAuthLoading(false);
      });

    const {
      data: { subscription },
    } =     supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      setRecoveryRequired(event === "PASSWORD_RECOVERY");
      setAuthError("");
      setAuthNotice("");
      setAuthLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setScreen(getScreenFromUrl());
      setDate(getUrlDate());
      setSelectedClass(getUrlFilter("class", "all"));
      setSearch(getUrlFilter("q", ""));
      setStatusFilter(getUrlFilter("status", "all"));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const breakpoint = window.matchMedia("(max-width: 700px)");
    const onBreakpointChange = () => {
      setIsMobile(breakpoint.matches);
      if (!breakpoint.matches) setMobileNavOpen(false);
    };
    breakpoint.addEventListener("change", onBreakpointChange);
    return () => breakpoint.removeEventListener("change", onBreakpointChange);
  }, []);

  useEffect(() => {
    if (!demoMode) return;
    localStorage.setItem(attendanceStorageKey, JSON.stringify(attendanceByDate));
  }, [attendanceByDate, demoMode]);

  useEffect(() => {
    if (!demoMode) return;
    localStorage.setItem(studentStorageKey, JSON.stringify(students));
  }, [students, demoMode]);

  useEffect(() => {
    if (!demoMode) return;
    localStorage.setItem(classStorageKey, JSON.stringify(classes));
  }, [classes, demoMode]);

  useEffect(() => {
    if (demoMode) {
      setLoading(false);
      return;
    }
    if (!user) {
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError("");
    loadSupabaseWorkspace(user, date)
      .then((data) => {
        if (!active) return;
        setClasses(data.classes);
        setStudents(data.students);
        setAttendanceByDate((current) => ({ ...current, [date]: data.attendance }));
        setStaff(data.staff);
        setProfile(data.profile);
      })
      .catch((loadError: unknown) => {
        if (active) setError(`Could not load the GTEC workspace. ${errorMessage(loadError)}`);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [date, demoMode, user]);

  const activeStudents = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return students.filter((student) => {
      const studentClass = classes.find((item) => item.id === student.classId);
      const matchesClass = selectedClass === "all" || student.classId === selectedClass;
      const matchesSearch =
        !query ||
        [student.name, student.number, student.email, studentClass?.code, studentClass?.section]
          .filter(Boolean)
          .some((value) => value!.toLocaleLowerCase().includes(query));
      const currentStatus = attendance[student.id] ?? "unmarked";
      const matchesStatus = statusFilter === "all" || currentStatus === statusFilter;
      return matchesClass && matchesSearch && matchesStatus;
    });
  }, [attendance, classes, search, selectedClass, statusFilter, students]);

  const counts = useMemo(() => {
    const visible = students.filter(
      (student) => selectedClass === "all" || student.classId === selectedClass,
    );
    return visible.reduce(
      (result, student) => {
        const status = attendance[student.id] ?? "unmarked";
        result.total += 1;
        if (status === "present") result.present += 1;
        if (status === "late") result.late += 1;
        if (status === "absent") result.absent += 1;
        if (status === "excused") result.excused += 1;
        if (status === "unmarked") result.unmarked += 1;
        return result;
      },
      { total: 0, present: 0, late: 0, absent: 0, excused: 0, unmarked: 0 },
    );
  }, [attendance, selectedClass, students]);

  const navigate = (nextScreen: Screen) => {
    setScreen(nextScreen);
    setMobileNavOpen(false);
    setMessage("");
    setError("");
    const params = new URLSearchParams(window.location.search);
    params.set("view", nextScreen);
    window.history.pushState(null, "", `${window.location.pathname}?${params.toString()}`);
  };

  const setUrlFilter = (key: string, value: string, fallback: string) => {
    const params = new URLSearchParams(window.location.search);
    if (value === fallback) params.delete(key);
    else params.set(key, value);
    const query = params.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
    );
  };

  const updateDate = (value: string) => {
    setDate(value);
    setUrlFilter("date", value, today);
  };

  const updateClassFilter = (value: string) => {
    setSelectedClass(value);
    setUrlFilter("class", value, "all");
  };

  const updateSearch = (value: string) => {
    setSearch(value);
    setUrlFilter("q", value, "");
  };

  const updateStatusFilter = (value: string) => {
    setStatusFilter(value);
    setUrlFilter("status", value, "all");
  };

  const setStudentAttendance = async (studentId: string, status: AttendanceValue) => {
    const student = students.find((item) => item.id === studentId);
    if (!student) return;
    setBusyRows((current) => [...current, studentId]);
    setMessage("");
    setError("");
    try {
      if (supabase) {
        if (status === "unmarked") {
          const { data: cleared, error: clearError } = await supabase.rpc("clear_attendance_record", {
            p_student_id: studentId,
            p_session_date: date,
          });
          if (clearError) throw clearError;
          if (cleared !== true) throw new Error("The register did not confirm the status change.");
        } else {
          const { data: recordId, error: saveError } = await supabase.rpc("save_attendance_record", {
            p_student_id: studentId,
            p_session_date: date,
            p_status: status,
          });
          if (saveError) throw saveError;
          if (!recordId) throw new Error("The register did not confirm the status change.");
        }
      }

      setAttendanceByDate((current) => {
        const nextAttendance = { ...(current[date] ?? {}) };
        if (status === "unmarked") delete nextAttendance[studentId];
        else nextAttendance[studentId] = status;
        return { ...current, [date]: nextAttendance };
      });
      setMessage(demoMode ? "Saved in this browser’s demo workspace." : "Attendance saved.");
    } catch (saveError) {
      setError(`Attendance was not saved. ${errorMessage(saveError)}`);
    } finally {
      setBusyRows((current) => current.filter((id) => id !== studentId));
    }
  };

  const markAllPresent = async () => {
    const notPresent = students.filter(
      (student) =>
        (selectedClass === "all" || student.classId === selectedClass) &&
        (attendance[student.id] ?? "unmarked") !== "present",
    );
    for (const student of notPresent) {
      await setStudentAttendance(student.id, "present");
    }
  };

  const addStudent = async (formData: { name: string; number: string; email: string; classId: string }) => {
    setError("");
    setMessage("");
    if (supabase) {
      const { data, error: insertError } = await supabase
        .from("students")
        .insert({
          organization_id: profile.organizationId,
          class_id: formData.classId || null,
          student_number: formData.number.trim(),
          full_name: formData.name.trim(),
          email: formData.email.trim() || null,
        })
        .select("id, student_number, full_name, email, class_id")
        .single();
      if (insertError) throw insertError;
      setStudents((current) => [
        ...current,
        {
          id: data.id,
          number: data.student_number,
          name: data.full_name,
          email: data.email ?? "",
          classId: data.class_id ?? "",
        },
      ]);
    } else {
      setStudents((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          number: formData.number.trim(),
          name: formData.name.trim(),
          email: formData.email.trim(),
          classId: formData.classId,
        },
      ]);
    }
    setStudentOpen(false);
    setMessage("Student added to the directory.");
  };

  const addClass = async (formData: { code: string; name: string; section: string }) => {
    setError("");
    setMessage("");
    if (supabase) {
      const { data, error: insertError } = await supabase
        .from("classes")
        .insert({
          organization_id: profile.organizationId,
          class_code: formData.code.trim().toUpperCase(),
          name: formData.name.trim(),
          section: formData.section.trim(),
        })
        .select("id, class_code, name, section")
        .single();
      if (insertError) throw insertError;
      setClasses((current) => [
        ...current,
        { id: data.id, code: data.class_code, name: data.name, section: data.section },
      ]);
    } else {
      setClasses((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          code: formData.code.trim().toUpperCase(),
          name: formData.name.trim(),
          section: formData.section.trim(),
        },
      ]);
    }
    setMessage("Class added to the workspace.");
  };

  const assignStudentClass = async (studentId: string, classId: string) => {
    setBusyRows((current) => [...current, studentId]);
    setError("");
    setMessage("");
    try {
      if (supabase) {
        const { error: updateError } = await supabase
          .from("students")
          .update({ class_id: classId || null })
          .eq("id", studentId);
        if (updateError) throw updateError;
      }
      setStudents((current) =>
        current.map((student) => student.id === studentId ? { ...student, classId } : student),
      );
      setMessage(demoMode ? "Class assignment saved in this browser." : "Class assignment saved.");
    } catch (updateError) {
      setError(`Class assignment was not saved. ${errorMessage(updateError)}`);
    } finally {
      setBusyRows((current) => current.filter((id) => id !== studentId));
    }
  };

  const inviteStaff = async (formData: { name: string; email: string; role: "admin" | "staff" }) => {
    if (!supabase) {
      throw new Error("Email invitations are off in demo mode. Connect Supabase and deploy the invite-user function to send email.");
    }
    const { data: inviteData, error: inviteError } = await supabase.functions.invoke("invite-user", {
      body: {
        fullName: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        role: formData.role,
      },
    });
    if (inviteError) throw inviteError;
    if (inviteData?.invited !== true) {
      throw new Error("The invite function did not confirm delivery. Check its response and try again.");
    }
    setStaff((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        role: formData.role,
      },
    ]);
    setInviteOpen(false);
  };

  const exportCsv = () => {
    const rows = [
      ["Student ID", "Student name", "Class", "Email", "Attendance"],
      ...activeStudents.map((student) => {
        const classroom = classes.find((item) => item.id === student.classId);
        return [
          student.number,
          student.name,
          classroom ? `${classroom.name} ${classroom.section}` : "Unassigned",
          student.email,
          statusLabel(attendance[student.id] ?? "unmarked"),
        ];
      }),
    ];
    const csv = rows
      .map((row) => row.map((field) => `"${field.replaceAll('"', '""')}"`).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `gtec-attendance-${date}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    setAuthBusy(true);
    setAuthError("");
    setAuthNotice("");
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: authEmail.trim(),
        password: authPassword,
      });
      if (signInError) throw signInError;
    } catch (signInError) {
      setAuthError(`Could not sign in. ${errorMessage(signInError)}`);
    } finally {
      setAuthBusy(false);
    }
  };

  const sendPasswordReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    setAuthBusy(true);
    setAuthError("");
    setAuthNotice("");
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(authEmail.trim());
      if (resetError) throw resetError;
      setAuthNotice("If the address belongs to a GTEC account, a password reset email is on its way.");
    } catch (resetError) {
      setAuthError(`Could not request a reset. ${errorMessage(resetError)}`);
    } finally {
      setAuthBusy(false);
    }
  };

  const updatePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    const formData = new FormData(event.currentTarget);
    const password = String(formData.get("newPassword") ?? "");
    if (password.length < 8) {
      setPasswordUpdateError("Use at least 8 characters for your new password.");
      return;
    }

    setPasswordUpdateBusy(true);
    setPasswordUpdateError("");
    setPasswordUpdateNotice("");
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setPasswordUpdateNotice("Password updated. Your GTEC workspace is ready.");
      setRecoveryRequired(false);
    } catch (updateError) {
      setPasswordUpdateError(`Could not update your password. ${errorMessage(updateError)}`);
    } finally {
      setPasswordUpdateBusy(false);
    }
  };

  const signOut = async () => {
    if (!supabase) return;
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) setError(`Could not sign out. ${signOutError.message}`);
  };

  if (authLoading) {
    return <LoadingScreen label="Connecting to GTEC" />;
  }

  if (supabase && !user) {
    return (
      <AuthScreen
        mode={authMode}
        email={authEmail}
        password={authPassword}
        busy={authBusy}
        notice={authNotice}
        error={authError || error}
        onEmailChange={setAuthEmail}
        onPasswordChange={setAuthPassword}
        onModeChange={(mode) => {
          setAuthMode(mode);
          setAuthNotice("");
          setAuthError("");
        }}
        onSignIn={signIn}
        onReset={sendPasswordReset}
      />
    );
  }

  if (supabase && user && recoveryRequired) {
    return (
      <PasswordUpdateScreen
        busy={passwordUpdateBusy}
        error={passwordUpdateError}
        notice={passwordUpdateNotice}
        onSubmit={updatePassword}
      />
    );
  }

  const page = pageCopy[screen];
  const formattedDate = new Intl.DateTimeFormat("en", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${date}T12:00:00`));

  return (
    <div className="app-shell">
      <aside
        className={`sidebar ${mobileNavOpen ? "sidebar--open" : ""}`}
        aria-hidden={isMobile && !mobileNavOpen}
        inert={isMobile && !mobileNavOpen}
      >
        <a
          className="brand"
          href="?view=overview"
          aria-label="GTEC attendance overview"
          onClick={(event) => {
            event.preventDefault();
            navigate("overview");
          }}
        >
          <span className="brand__text">
            <strong>GTEC</strong>
            <span>Attendance</span>
          </span>
        </a>

        <div className="workspace-picker">
          <span className="workspace-picker__icon"><BookOpen size={16} /></span>
          <span className="workspace-picker__text">
            <strong>GTEC institute</strong>
            <span>{demoMode ? "Demo workspace" : "Attendance workspace"}</span>
          </span>
        </div>

        <nav className="main-nav" aria-label="Main navigation">
          <span className="nav-heading">Workspace</span>
          {navItems.map(({ id, label, icon: Icon }) => (
            <button
              className={`nav-link ${screen === id ? "nav-link--active" : ""}`}
              key={id}
              type="button"
              onClick={() => navigate(id)}
              aria-current={screen === id ? "page" : undefined}
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
              {id === "staff" && isAdmin && <span className="nav-link__access">Admin</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-help">
            <span className="sidebar-help__icon"><CircleHelp size={17} /></span>
            <span><strong>Need a hand?</strong><small>Ask your workspace admin</small></span>
          </div>
          <div className="account-row">
            <span className="avatar avatar--small">{initials(profile.name)}</span>
            <span className="account-row__text">
              <strong>{profile.name}</strong>
              <small>{profile.role === "admin" ? "Administrator" : "Staff member"}</small>
            </span>
            {supabase ? (
              <button className="icon-button account-row__action" type="button" onClick={signOut} aria-label="Sign out">
                <LogOut size={17} />
              </button>
            ) : null}
          </div>
        </div>
      </aside>

      {mobileNavOpen && (
        <button className="sidebar-backdrop" type="button" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation" />
      )}

      <main className="main-area">
        <header className="topbar">
          <button className="icon-button mobile-menu" type="button" aria-label="Open navigation" onClick={() => setMobileNavOpen(true)}>
            <Menu size={20} />
          </button>
          <div className="breadcrumbs">
            <span>GTEC institute</span><ChevronRight size={15} /><strong>{page.title}</strong>
          </div>
          <div className="topbar__actions">
            <div className="today-pill"><CalendarDays size={15} /><span>{formattedDate}</span></div>
            <span className="avatar">{initials(profile.name)}</span>
          </div>
        </header>

        <div className="page-content">
          {demoMode && (
            <div className="demo-banner" role="status">
              <span className="demo-banner__mark"><Activity size={16} /></span>
              <p><strong>Sample workspace.</strong> Changes stay in this browser. Connect Supabase to invite staff by email and sync records.</p>
              <button type="button" onClick={() => navigate("staff")}>Set up access <ArrowRight size={15} /></button>
            </div>
          )}

          {(error || message) && (
            <div className={`notice ${error ? "notice--error" : "notice--success"}`} role={error ? "alert" : "status"}>
              <span>{error || message}</span>
              <button className="icon-button notice__close" type="button" onClick={() => { setError(""); setMessage(""); }} aria-label="Dismiss message">
                <X size={16} />
              </button>
            </div>
          )}

          <div className="page-heading">
            <div>
              <h1>{page.title}</h1>
              <p>{page.description}</p>
            </div>
            <div className="page-heading__actions">
              {screen === "staff" && isAdmin && (
                <button className="button button--primary" type="button" onClick={() => setInviteOpen(true)}>
                  <Mail size={16} /> Invite by email
                </button>
              )}
              {screen === "students" && (
                <button className="button button--primary" type="button" onClick={() => setStudentOpen(true)}>
                  <Plus size={17} /> Add student
                </button>
              )}
              {screen === "classes" && isAdmin && (
                <button className="button button--primary" type="button" onClick={() => setClassOpen(true)}>
                  <Plus size={17} /> Add class
                </button>
              )}
              {(screen === "attendance" || screen === "overview") && (
                <button className="button button--secondary" type="button" onClick={exportCsv} disabled={students.length === 0}>
                  <ArrowDownToLine size={16} /> Export
                </button>
              )}
            </div>
          </div>

          {screen === "overview" && (
            <OverviewScreen
              counts={counts}
              classes={classes}
              students={students}
              attendance={attendance}
              loading={loading}
              onViewAttendance={() => navigate("attendance")}
              onSelectClass={updateClassFilter}
            />
          )}

          {(screen === "attendance" || screen === "students") && (
            <RegisterScreen
              screen={screen}
              classes={classes}
              students={activeStudents}
              allStudentCount={students.length}
              attendance={attendance}
              loading={loading}
              search={search}
              selectedClass={selectedClass}
              statusFilter={statusFilter}
              busyRows={busyRows}
              onSearch={updateSearch}
              onSelectClass={updateClassFilter}
              onStatusFilter={updateStatusFilter}
              onDateChange={updateDate}
              onAttendanceChange={setStudentAttendance}
              onClassChange={assignStudentClass}
              onMarkAll={markAllPresent}
              date={date}
            />
          )}

          {screen === "classes" && (
            <ClassesScreen
              classes={classes}
              students={students}
              attendance={attendance}
              loading={loading}
              isAdmin={isAdmin}
              onOpenRegister={(classId) => {
                updateClassFilter(classId);
                navigate("attendance");
              }}
            />
          )}

          {screen === "staff" && (
            <StaffScreen
              staff={staff}
              loading={loading}
              isAdmin={isAdmin}
              demoMode={demoMode}
              onInvite={() => setInviteOpen(true)}
            />
          )}

          <footer className="page-footer">
            <span>GTEC attendance</span>
            <span><ShieldCheck size={14} /> {demoMode ? "Local demo" : "Secure workspace"}</span>
          </footer>
        </div>
      </main>

      {inviteOpen && (
        <InviteDialog
          onClose={() => setInviteOpen(false)}
          onSubmit={inviteStaff}
          demoMode={demoMode}
        />
      )}
      {studentOpen && (
        <StudentDialog
          classes={classes}
          onClose={() => setStudentOpen(false)}
          onSubmit={addStudent}
        />
      )}
      {classOpen && (
        <ClassDialog
          onClose={() => setClassOpen(false)}
          onSubmit={async (formData) => {
            await addClass(formData);
            setClassOpen(false);
          }}
        />
      )}
    </div>
  );
}

function LoadingScreen({ label }: { label: string }) {
  return (
    <main className="auth-loading">
      <strong>GTEC</strong>
      <p>{label}</p>
    </main>
  );
}

function PasswordUpdateScreen({
  busy,
  error,
  notice,
  onSubmit,
}: {
  busy: boolean;
  error: string;
  notice: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <main className="auth-page auth-page--update">
      <div className="auth-panel">
        <a className="brand auth-brand" href="/" aria-label="GTEC attendance">
          <span className="brand__text"><strong>GTEC</strong><span>Attendance</span></span>
        </a>
        <h1>Choose a new password</h1>
        <p className="auth-panel__intro">Use at least eight characters to secure your GTEC account.</p>
        <form className="form-stack" onSubmit={onSubmit}>
          <label className="field">
            <span>New password</span>
            <input name="newPassword" type="password" autoComplete="new-password" minLength={8} required />
          </label>
          {error && <p className="form-message form-message--error" role="alert">{error}</p>}
          {notice && <p className="form-message form-message--success" role="status">{notice}</p>}
          <button className="button button--primary auth-submit" type="submit" disabled={busy}>
            {busy ? "Updating…" : "Update password"}
          </button>
        </form>
        <p className="auth-panel__foot"><ShieldCheck size={15} /> Access is managed by GTEC administrators.</p>
      </div>
      <div className="auth-aside">
        <div className="auth-aside__grid" aria-hidden="true">
          <span>GTEC attendance</span>
          <div className="auth-aside__rule" />
          <strong>Keep every<br />class in view.</strong>
          <div className="auth-aside__mini">
            <span><Check size={15} /> Class registers</span>
            <span><Check size={15} /> Staff access by email</span>
            <span><Check size={15} /> Supabase secured</span>
          </div>
        </div>
      </div>
    </main>
  );
}

function AuthScreen({
  mode,
  email,
  password,
  busy,
  notice,
  error,
  onEmailChange,
  onPasswordChange,
  onModeChange,
  onSignIn,
  onReset,
}: {
  mode: "sign-in" | "reset";
  email: string;
  password: string;
  busy: boolean;
  notice: string;
  error: string;
  onEmailChange: (email: string) => void;
  onPasswordChange: (password: string) => void;
  onModeChange: (mode: "sign-in" | "reset") => void;
  onSignIn: (event: FormEvent<HTMLFormElement>) => void;
  onReset: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <main className="auth-page">
      <div className="auth-panel">
        <a className="brand auth-brand" href="/" aria-label="GTEC attendance">
          <span className="brand__text"><strong>GTEC</strong><span>Attendance</span></span>
        </a>
        <h1>{mode === "sign-in" ? "Welcome back" : "Reset your password"}</h1>
        <p className="auth-panel__intro">
          {mode === "sign-in"
            ? "Sign in with the email address invited to your GTEC workspace."
            : "We’ll send a reset link if this email belongs to a GTEC account."}
        </p>
        <form className="form-stack" onSubmit={mode === "sign-in" ? onSignIn : onReset}>
          <label className="field">
            <span>Email address</span>
            <input
              type="email"
              name="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => onEmailChange(event.target.value)}
              placeholder="name@example.com"
            />
          </label>
          {mode === "sign-in" && (
            <label className="field">
              <span>Password</span>
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => onPasswordChange(event.target.value)}
              />
            </label>
          )}
          {error && <p className="form-message form-message--error" role="alert">{error}</p>}
          {notice && <p className="form-message form-message--success" role="status">{notice}</p>}
          <button className="button button--primary auth-submit" type="submit" disabled={busy}>
            {busy ? "Please wait…" : mode === "sign-in" ? "Sign in" : "Send reset link"}
          </button>
        </form>
        <button
          className="text-button auth-switch"
          type="button"
          onClick={() => onModeChange(mode === "sign-in" ? "reset" : "sign-in")}
        >
          {mode === "sign-in" ? "Forgot your password?" : "Back to sign in"}
        </button>
        <p className="auth-panel__foot"><ShieldCheck size={15} /> Access is managed by GTEC administrators.</p>
      </div>
      <div className="auth-aside">
        <div className="auth-aside__grid" aria-hidden="true">
          <span>GTEC attendance</span>
          <div className="auth-aside__rule" />
          <strong>One register.<br />A clearer day.</strong>
          <div className="auth-aside__mini">
            <span><Check size={15} /> Class registers</span>
            <span><Check size={15} /> Staff access by email</span>
            <span><Check size={15} /> Supabase secured</span>
          </div>
        </div>
      </div>
    </main>
  );
}

function OverviewScreen({
  counts,
  classes,
  students,
  attendance,
  loading,
  onViewAttendance,
  onSelectClass,
}: {
  counts: { total: number; present: number; late: number; absent: number; excused: number; unmarked: number };
  classes: Classroom[];
  students: Student[];
  attendance: Partial<Record<string, AttendanceStatus>>;
  loading: boolean;
  onViewAttendance: () => void;
  onSelectClass: (classId: string) => void;
}) {
  const rate = counts.total ? Math.round((counts.present / counts.total) * 100) : 0;
  return (
    <>
      <section className="summary-grid" aria-label="Attendance summary">
        <SummaryCard label="Present" value={counts.present} detail={`${rate}% of this roster`} tone="positive" icon={<CheckCheck size={17} />} />
        <SummaryCard label="Late" value={counts.late} detail="Needs a quick review" tone="warning" icon={<Clock3 size={17} />} />
        <SummaryCard label="Absent" value={counts.absent} detail="Not marked present" tone="negative" icon={<UserRound size={17} />} />
        <SummaryCard label="Not marked" value={counts.unmarked} detail="Still to complete" tone="neutral" icon={<Activity size={17} />} />
      </section>

      <div className="overview-grid">
        <section className="panel class-panel">
          <div className="panel-heading">
            <div>
              <h2>Attendance by class</h2>
              <p>Today’s register, by class group.</p>
            </div>
            <button className="text-button" type="button" onClick={onViewAttendance}>Open register <ArrowRight size={15} /></button>
          </div>
          {loading ? (
            <div className="skeleton-list" aria-label="Loading class attendance">
              {[1, 2, 3].map((item) => <div className="skeleton-row" key={item} />)}
            </div>
          ) : classes.length === 0 ? (
            <EmptyState title="No classes yet" detail="Add a class in Supabase before assigning student registers." />
          ) : (
            <div className="class-list">
              {classes.map((classroom) => {
                const roster = students.filter((student) => student.classId === classroom.id);
                const present = roster.filter((student) => attendance[student.id] === "present").length;
                const classRate = roster.length ? Math.round((present / roster.length) * 100) : 0;
                return (
                  <button
                    className="class-row"
                    key={classroom.id}
                    type="button"
                    onClick={() => {
                      onSelectClass(classroom.id);
                      onViewAttendance();
                    }}
                  >
                    <span className="class-row__icon"><BookOpen size={17} /></span>
                    <span className="class-row__name"><strong>{classroom.name}</strong><small>{classroom.section} <span>·</span> {classroom.code}</small></span>
                    <span className="class-row__progress" aria-label={`${present} present out of ${roster.length}`}>
                      <span style={{ width: `${classRate}%` }} />
                    </span>
                    <span className="class-row__count">{present}<small> / {roster.length}</small></span>
                    <ChevronRight className="class-row__arrow" size={16} />
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="panel register-preview">
          <div className="panel-heading">
            <div>
              <h2>Register progress</h2>
              <p>Students marked for today.</p>
            </div>
            <span className="progress-ring" style={{ "--progress": `${counts.total ? (counts.total - counts.unmarked) / counts.total : 0}` } as React.CSSProperties}>
              <span>{counts.total ? Math.round(((counts.total - counts.unmarked) / counts.total) * 100) : 0}%</span>
            </span>
          </div>
          <div className="progress-breakdown">
            <ProgressLine label="Present" value={counts.present} total={counts.total} tone="positive" />
            <ProgressLine label="Late" value={counts.late} total={counts.total} tone="warning" />
            <ProgressLine label="Absent" value={counts.absent} total={counts.total} tone="negative" />
            <ProgressLine label="Excused" value={counts.excused} total={counts.total} tone="neutral" />
          </div>
          <button className="button button--secondary register-preview__button" type="button" onClick={onViewAttendance}>
            Review register <ArrowRight size={15} />
          </button>
        </section>
      </div>

      <section className="panel recent-panel">
        <div className="panel-heading">
          <div>
            <h2>Latest student records</h2>
            <p>A quick look at the current attendance list.</p>
          </div>
          <button className="text-button" type="button" onClick={onViewAttendance}>View all <ArrowRight size={15} /></button>
        </div>
        {loading ? (
          <div className="skeleton-list" aria-label="Loading student records">
            {[1, 2, 3].map((item) => <div className="skeleton-row" key={item} />)}
          </div>
        ) : students.length === 0 ? (
          <EmptyState title="The student list is empty" detail="Add students to a class to start a register." />
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Student</th><th>Student ID</th><th>Class</th><th>Attendance</th></tr></thead>
              <tbody>
                {students.slice(0, 5).map((student) => (
                  <StudentRow key={student.id} student={student} classes={classes} status={attendance[student.id] ?? "unmarked"} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function SummaryCard({
  label,
  value,
  detail,
  tone,
  icon,
}: {
  label: string;
  value: number;
  detail: string;
  tone: string;
  icon: ReactNode;
}) {
  return (
    <article className={`summary-card summary-card--${tone}`}>
      <div className="summary-card__top"><span>{label}</span><span className="summary-card__icon">{icon}</span></div>
      <strong className="summary-card__value">{value}</strong>
      <span className="summary-card__detail">{detail}</span>
    </article>
  );
}

function ProgressLine({ label, value, total, tone }: { label: string; value: number; total: number; tone: string }) {
  return (
    <div className="progress-line">
      <span className={`progress-line__swatch progress-line__swatch--${tone}`} />
      <span className="progress-line__label">{label}</span>
      <strong>{value}</strong>
      <span className="progress-line__track"><span className={`progress-line__fill progress-line__fill--${tone}`} style={{ width: `${total ? (value / total) * 100 : 0}%` }} /></span>
    </div>
  );
}

function RegisterScreen({
  screen,
  classes,
  students,
  allStudentCount,
  attendance,
  loading,
  search,
  selectedClass,
  statusFilter,
  busyRows,
  onSearch,
  onSelectClass,
  onStatusFilter,
  onDateChange,
  onAttendanceChange,
  onClassChange,
  onMarkAll,
  date,
}: {
  screen: "attendance" | "students";
  classes: Classroom[];
  students: Student[];
  allStudentCount: number;
  attendance: Partial<Record<string, AttendanceStatus>>;
  loading: boolean;
  search: string;
  selectedClass: string;
  statusFilter: string;
  busyRows: string[];
  onSearch: (value: string) => void;
  onSelectClass: (value: string) => void;
  onStatusFilter: (value: string) => void;
  onDateChange: (value: string) => void;
  onAttendanceChange: (studentId: string, status: AttendanceValue) => void;
  onClassChange: (studentId: string, classId: string) => void;
  onMarkAll: () => void;
  date: string;
}) {
  const classScoped = screen === "students";
  return (
    <section className="panel register-panel">
      <div className="register-toolbar">
        <div className="register-toolbar__meta">
          <span className="register-toolbar__label">{screen === "attendance" ? "Daily register" : "All students"}</span>
          <span>{loading ? "Loading records…" : `${students.length} of ${classScoped ? allStudentCount : allStudentCount} students`}</span>
        </div>
        <div className="register-toolbar__controls">
          {screen === "attendance" && (
            <label className="date-control">
              <CalendarDays size={15} />
              <span className="visually-hidden">Attendance date</span>
              <input type="date" value={date} onChange={(event) => onDateChange(event.target.value)} />
            </label>
          )}
          <label className="select-control">
            <span className="visually-hidden">Filter by class</span>
            <select value={selectedClass} onChange={(event) => onSelectClass(event.target.value)}>
              <option value="all">All classes</option>
              {classes.map((classroom) => <option value={classroom.id} key={classroom.id}>{classroom.code}</option>)}
            </select>
            <ChevronDown size={14} />
          </label>
          {screen === "attendance" && (
            <label className="select-control">
              <span className="visually-hidden">Filter by attendance</span>
              <select value={statusFilter} onChange={(event) => onStatusFilter(event.target.value)}>
                <option value="all">All statuses</option>
                <option value="present">Present</option>
                <option value="late">Late</option>
                <option value="absent">Absent</option>
                <option value="excused">Excused</option>
                <option value="unmarked">Not marked</option>
              </select>
              <ChevronDown size={14} />
            </label>
          )}
          <label className="search-control">
            <Search size={16} />
            <span className="visually-hidden">Search students</span>
            <input type="search" value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Search students" />
            {search && <button className="search-control__clear" type="button" aria-label="Clear search" onClick={() => onSearch("")}><X size={14} /></button>}
          </label>
          {screen === "attendance" && (
            <button className="button button--secondary button--compact" type="button" onClick={onMarkAll} disabled={students.length === 0 || loading}>
              <CheckCheck size={15} /> Mark present
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="skeleton-list register-skeleton" aria-label="Loading register">
          {[1, 2, 3, 4].map((item) => <div className="skeleton-row" key={item} />)}
        </div>
      ) : students.length === 0 ? (
        <EmptyState
          title={search || statusFilter !== "all" || selectedClass !== "all" ? "No students match these filters" : "No students in this register"}
          detail={search || statusFilter !== "all" || selectedClass !== "all" ? "Try a different search or clear a filter." : "Add students and assign them to a class to take attendance."}
        />
      ) : (
        <div className="table-scroll">
          <table className="data-table register-table">
            <thead>
              <tr><th>Student</th><th>Student ID</th><th>Class</th><th>Email</th><th>Attendance</th></tr>
            </thead>
            <tbody>
              {students.map((student) => (
                <StudentRow
                  key={student.id}
                  student={student}
                  classes={classes}
                  status={attendance[student.id] ?? "unmarked"}
                  editable={screen === "attendance"}
                  editableClass={screen === "students"}
                  busy={busyRows.includes(student.id)}
                  onStatusChange={(status) => onAttendanceChange(student.id, status)}
                  onClassChange={(classId) => onClassChange(student.id, classId)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="table-footer">
        <span>{loading ? " " : `${students.length} shown`}</span>
        <span>Attendance changes save {screen === "attendance" ? "when a status is selected" : "in the register"}.</span>
      </div>
    </section>
  );
}

function StudentRow({
  student,
  classes,
  status,
  editable = false,
  editableClass = false,
  busy = false,
  onStatusChange,
  onClassChange,
}: {
  student: Student;
  classes: Classroom[];
  status: AttendanceValue;
  editable?: boolean;
  editableClass?: boolean;
  busy?: boolean;
  onStatusChange?: (status: AttendanceValue) => void;
  onClassChange?: (classId: string) => void;
}) {
  const classroom = classes.find((item) => item.id === student.classId);
  return (
    <tr>
      <td>
        <div className="student-cell">
          <span className="avatar avatar--student">{initials(student.name)}</span>
          <span className="student-cell__text"><strong>{student.name}</strong><small>{student.email || "No email added"}</small></span>
        </div>
      </td>
      <td className="mono-cell">{student.number}</td>
      <td>
        {editableClass ? (
          <label className="class-assignment">
            <span className="visually-hidden">Class for {student.name}</span>
            <select
              aria-label={`Class for ${student.name}`}
              value={student.classId}
              disabled={busy}
              onChange={(event) => onClassChange?.(event.target.value)}
            >
              <option value="">Unassigned</option>
              {classes.map((item) => <option value={item.id} key={item.id}>{item.code}</option>)}
            </select>
            <ChevronDown size={12} />
          </label>
        ) : classroom ? <span className="class-chip">{classroom.code}</span> : <span className="muted-cell">Unassigned</span>}
      </td>
      <td className="email-cell">{student.email || "—"}</td>
      <td>
        {editable ? (
          <label className={`status-select status-select--${status}`}>
            <span className="visually-hidden">{student.name} attendance status</span>
            <select
              value={status}
              disabled={busy}
              aria-label={`Attendance status for ${student.name}`}
              onChange={(event) => onStatusChange?.(event.target.value as AttendanceValue)}
            >
              <option value="unmarked">Not marked</option>
              <option value="present">Present</option>
              <option value="late">Late</option>
              <option value="absent">Absent</option>
              <option value="excused">Excused</option>
            </select>
            <ChevronDown size={13} />
          </label>
        ) : (
          <StatusBadge status={status} />
        )}
      </td>
    </tr>
  );
}

function StatusBadge({ status }: { status: AttendanceValue }) {
  return <span className={`status-badge status-badge--${status}`}>{statusLabel(status)}</span>;
}

function ClassesScreen({
  classes,
  students,
  attendance,
  loading,
  isAdmin,
  onOpenRegister,
}: {
  classes: Classroom[];
  students: Student[];
  attendance: Partial<Record<string, AttendanceStatus>>;
  loading: boolean;
  isAdmin: boolean;
  onOpenRegister: (classId: string) => void;
}) {
  if (loading) {
    return <div className="class-card-grid" aria-label="Loading classes">{[1, 2, 3].map((item) => <div className="class-card skeleton-card" key={item} />)}</div>;
  }
  if (classes.length === 0) {
    return (
      <section className="panel">
        <EmptyState
          title="No classes yet"
          detail={isAdmin ? "Create a class to organize student registers." : "Ask a workspace administrator to create your first class."}
        />
      </section>
    );
  }
  return (
    <section className="class-card-grid">
      {classes.map((classroom) => {
        const roster = students.filter((student) => student.classId === classroom.id);
        const present = roster.filter((student) => attendance[student.id] === "present").length;
        const marked = roster.filter((student) => attendance[student.id]).length;
        return (
          <article className="panel class-card" key={classroom.id}>
            <div className="class-card__top">            <span className="class-chip">{classroom.code}</span></div>
            <h2>{classroom.name}</h2>
            <p>{classroom.section}</p>
            <div className="class-card__numbers">
              <span><strong>{roster.length}</strong><small>Students</small></span>
              <span><strong>{present}</strong><small>Present</small></span>
              <span><strong>{marked}</strong><small>Marked</small></span>
            </div>
            <button className="button button--secondary class-card__action" type="button" onClick={() => onOpenRegister(classroom.id)}>
              Open register <ArrowRight size={15} />
            </button>
          </article>
        );
      })}
    </section>
  );
}

function StaffScreen({
  staff,
  loading,
  isAdmin,
  demoMode,
  onInvite,
}: {
  staff: StaffMember[];
  loading: boolean;
  isAdmin: boolean;
  demoMode: boolean;
  onInvite: () => void;
}) {
  return (
    <>
      <section className="access-panel">
        <span className="access-panel__icon"><ShieldCheck size={20} /></span>
        <div>
          <h2>{isAdmin ? "Administrator controls" : "Staff access"}</h2>
          <p>
            {isAdmin
              ? "Workspace administrators can invite staff by email and choose their access role."
              : "Staff can manage student records and attendance. Only an administrator can invite colleagues."}
          </p>
        </div>
        {isAdmin && (
          <button className="button button--primary button--compact" type="button" onClick={onInvite}>
            <Mail size={15} /> Invite by email
          </button>
        )}
      </section>

      {demoMode && (
        <section className="setup-note">
          <div className="setup-note__icon"><Settings2 size={18} /></div>
          <div>
            <h2>Email invitations need Supabase</h2>
            <p>Demo mode never sends email. Add your Supabase URL and public anon key, deploy the invite function, and configure email delivery in Supabase Auth.</p>
          </div>
        </section>
      )}

      <section className="panel staff-panel">
        <div className="panel-heading">
          <div><h2>Workspace members</h2><p>{loading ? "Loading staff…" : `${staff.length} staff ${staff.length === 1 ? "member" : "members"}`}</p></div>
          <span className="member-count"><Users size={15} /> {staff.length}</span>
        </div>
        {loading ? (
          <div className="skeleton-list">{[1, 2].map((item) => <div className="skeleton-row" key={item} />)}</div>
        ) : staff.length === 0 ? (
          <EmptyState title="No staff accounts yet" detail="Invite a colleague by email to give them access to GTEC attendance." />
        ) : (
          <div className="staff-list">
            {staff.map((member) => (
              <div className="staff-row" key={member.id}>
                <span className="avatar">{initials(member.name)}</span>
                <span className="staff-row__name"><strong>{member.name}</strong><small>{member.email}</small></span>
                <span className={`role-badge ${member.role === "admin" ? "role-badge--admin" : ""}`}>
                  {member.role === "admin" ? <ShieldCheck size={14} /> : <UserRound size={14} />}
                  {member.role === "admin" ? "Administrator" : "Staff"}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="empty-state">
      <span className="empty-state__icon"><Users size={18} /></span>
      <div><strong>{title}</strong><p>{detail}</p></div>
    </div>
  );
}

function DialogFrame({
  title,
  description,
  onClose,
  children,
}: {
  title: string;
  description: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const close = () => onCloseRef.current();
    dialog.addEventListener("close", close);
    dialog.showModal();
    return () => {
      dialog.removeEventListener("close", close);
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      className="dialog"
      ref={dialogRef}
      aria-labelledby="dialog-title"
      aria-describedby="dialog-description"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) dialogRef.current?.close();
      }}
    >
        <header className="dialog__header">
          <div><h2 id="dialog-title">{title}</h2><p id="dialog-description">{description}</p></div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close dialog"><X size={18} /></button>
        </header>
        {children}
    </dialog>
  );
}

function InviteDialog({
  onClose,
  onSubmit,
  demoMode,
}: {
  onClose: () => void;
  onSubmit: (formData: { name: string; email: string; role: "admin" | "staff" }) => Promise<void>;
  demoMode: boolean;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "staff">("staff");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSubmit({ name, email, role });
    } catch (submitError) {
      setError(errorMessage(submitError));
    } finally {
      setBusy(false);
    }
  };
  return (
    <DialogFrame title="Invite a staff member" description="An invitation link will be sent to their email address." onClose={onClose}>
      <form className="form-stack dialog-form" onSubmit={submit}>
        <label className="field"><span>Full name</span><input name="name" autoComplete="name" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label className="field"><span>Email address</span><input name="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" /></label>
        <label className="field">
          <span>Access role</span>
          <select value={role} onChange={(event) => setRole(event.target.value as "admin" | "staff")}>
            <option value="staff">Staff, attendance and student records</option>
            <option value="admin">Administrator, manage workspace access</option>
          </select>
        </label>
        {demoMode && <p className="form-hint">This sample form will not send an email until Supabase is connected.</p>}
        {error && <p className="form-message form-message--error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button className="button button--secondary" type="button" onClick={onClose}>Cancel</button>
          <button className="button button--primary" type="submit" disabled={busy}>{busy ? "Sending…" : "Send invitation"}</button>
        </div>
      </form>
    </DialogFrame>
  );
}

function StudentDialog({
  classes,
  onClose,
  onSubmit,
}: {
  classes: Classroom[];
  onClose: () => void;
  onSubmit: (formData: { name: string; number: string; email: string; classId: string }) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [number, setNumber] = useState("");
  const [email, setEmail] = useState("");
  const [classId, setClassId] = useState(classes[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSubmit({ name, number, email, classId });
    } catch (submitError) {
      setError(errorMessage(submitError));
    } finally {
      setBusy(false);
    }
  };
  return (
    <DialogFrame title="Add a student" description="Add a student record to the GTEC directory." onClose={onClose}>
      <form className="form-stack dialog-form" onSubmit={submit}>
        <label className="field"><span>Full name</span><input name="fullName" autoComplete="name" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label className="field"><span>Student ID</span><input name="studentNumber" required maxLength={32} value={number} onChange={(event) => setNumber(event.target.value)} /></label>
        <label className="field"><span>Email address <small>Optional</small></span><input name="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <label className="field">
          <span>Class</span>
          <select value={classId} onChange={(event) => setClassId(event.target.value)}>
            <option value="">Unassigned</option>
            {classes.map((classroom) => <option value={classroom.id} key={classroom.id}>{classroom.code} · {classroom.section}</option>)}
          </select>
        </label>
        {error && <p className="form-message form-message--error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button className="button button--secondary" type="button" onClick={onClose}>Cancel</button>
          <button className="button button--primary" type="submit" disabled={busy}>{busy ? "Saving…" : "Add student"}</button>
        </div>
      </form>
    </DialogFrame>
  );
}

function ClassDialog({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (formData: { code: string; name: string; section: string }) => Promise<void>;
}) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [section, setSection] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSubmit({ code, name, section });
    } catch (submitError) {
      setError(errorMessage(submitError));
    } finally {
      setBusy(false);
    }
  };
  return (
    <DialogFrame title="Add a class" description="Create a class group for student records and attendance." onClose={onClose}>
      <form className="form-stack dialog-form" onSubmit={submit}>
        <label className="field">
          <span>Class code</span>
          <input name="classCode" required maxLength={24} value={code} onChange={(event) => setCode(event.target.value)} placeholder="ICT-1A" />
        </label>
        <label className="field">
          <span>Class name</span>
          <input name="className" required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} placeholder="Information technology" />
        </label>
        <label className="field">
          <span>Section</span>
          <input name="section" required maxLength={60} value={section} onChange={(event) => setSection(event.target.value)} placeholder="Year 1 A" />
        </label>
        {error && <p className="form-message form-message--error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button className="button button--secondary" type="button" onClick={onClose}>Cancel</button>
          <button className="button button--primary" type="submit" disabled={busy}>{busy ? "Saving…" : "Add class"}</button>
        </div>
      </form>
    </DialogFrame>
  );
}

export default App;
