
import React, { useState, useEffect } from 'react';
import { ArrowLeft, Users, Zap, Target, TrendingUp, X, Flame, Award, Brain, FlaskConical, RefreshCw } from 'lucide-react';
import { User, Course } from '../types';
import { db } from '../services/db';
import { API_BASE_URL } from '../services/config';
import { AnalyticsScatterPlot, AnalyticStudent } from './AnalyticsScatterPlot';

interface CourseAnalyticsScreenProps {
    course: Course | null;
    onBack: () => void;
}

// Reusing StatCard from ProfileScreen style (inline for simplicity)
const StatCard = ({ icon: Icon, value, label, color }: { icon: any, value: string | number, label: string, color: string }) => (
    <div className="bg-duo-card border-2 border-duo-border rounded-2xl p-4 flex items-center space-x-4 flex-1">
        <div className={`${color} p-3 rounded-xl bg-white/5`}>
            <Icon size={24} />
        </div>
        <div>
            <h3 className="font-extrabold text-2xl text-white">{value}</h3>
            <p className="text-duo-muted text-xs font-bold uppercase tracking-widest">{label}</p>
        </div>
    </div>
);

// Simple SVG Graph (reused logic)
const EloGraph = ({ history }: { history: number[] }) => {
    if (!history || history.length < 2) {
        return (
            <div className="h-40 flex items-center justify-center text-duo-muted font-bold bg-duo-bg rounded-xl border-2 border-duo-border border-dashed">
                Not enough data for graph
            </div>
        );
    }

    const maxVal = Math.max(...history, 1000); // Default min max to keep scale reasonable
    const minVal = Math.min(...history, 600);

    // Add padding to graph
    const paddingY = (maxVal - minVal) * 0.1;
    const graphMax = Math.ceil((maxVal + paddingY) / 50) * 50;
    const graphMin = Math.floor((minVal - paddingY) / 50) * 50;
    const range = graphMax - graphMin || 100;

    // Viewbox
    const width = 300;
    const height = 150;
    const paddingLeft = 40;
    const paddingBottom = 20;

    // Helper to map values to coordinates
    const getX = (index: number) => paddingLeft + (index / (history.length - 1)) * (width - paddingLeft);
    const getY = (value: number) => height - paddingBottom - ((value - graphMin) / range) * (height - paddingBottom);

    const points = history.map((val, idx) => `${getX(idx)},${getY(val)}`).join(' ');

    // Area points for gradient fill
    const areaPoints = `${getX(0)},${height - paddingBottom} ${points} ${getX(history.length - 1)},${height - paddingBottom}`;

    // Y Axis Ticks
    const ticks = 4;
    const yTicks = Array.from({ length: ticks + 1 }, (_, i) => {
        const val = graphMin + (range / ticks) * i;
        return { val: Math.round(val), y: getY(val) };
    });

    return (
        <div className="w-full relative select-none">
            <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
                {/* Grid & Y Labels */}
                {yTicks.map(({ val, y }) => (
                    <g key={val}>
                        <line x1={paddingLeft} y1={y} x2={width} y2={y} stroke="#37464f" strokeWidth="1" strokeDasharray="4" opacity="0.5" />
                        <text x={paddingLeft - 8} y={y + 3} textAnchor="end" className="text-[10px] fill-duo-muted font-bold" style={{ fontFamily: 'Nunito' }}>{val}</text>
                    </g>
                ))}

                {/* Axes Lines */}
                <line x1={paddingLeft} y1={0} x2={paddingLeft} y2={height - paddingBottom} stroke="#52656d" strokeWidth="2" />
                <line x1={paddingLeft} y1={height - paddingBottom} x2={width} y2={height - paddingBottom} stroke="#52656d" strokeWidth="2" />

                {/* Data Path */}
                <path d={`M${points}`} fill="none" stroke="#ffc800" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />

                {/* Gradient Area */}
                <path d={`M${areaPoints} Z`} fill="url(#elo-gradient-analytics)" opacity="0.2" />

                <defs>
                    <linearGradient id="elo-gradient-analytics" x1="0" x2="0" y1="0" y2="1">
                        <stop offset="0%" stopColor="#ffc800" />
                        <stop offset="100%" stopColor="#ffc800" stopOpacity="0" />
                    </linearGradient>
                </defs>
            </svg>

            {/* X Labels */}
            <div className="flex justify-between text-xs text-duo-muted font-bold mt-2 pl-[40px]">
                <span>Lesson 1</span>
                <span>Current ({history[history.length - 1]})</span>
            </div>
        </div>
    );
};

const StudentDetailModal = ({ student, onClose }: { student: User, onClose: () => void }) => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in zoom-in-95">
        <div className="bg-duo-bg border-2 border-duo-border rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="p-6 border-b-2 border-duo-border flex justify-between items-center bg-duo-card">
                <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-full border-2 border-duo-border bg-duo-bg overflow-hidden">
                        {student.avatarUrl ? (
                            <img
                                src={student.avatarUrl}
                                className="w-full h-full object-cover"
                                alt={student.name}
                            />
                        ) : (
                            <div className="w-full h-full bg-duo-blue flex items-center justify-center text-white font-extrabold uppercase text-2xl">
                                {student.name.charAt(0)}
                            </div>
                        )}
                    </div>
                    <div>
                        <h2 className="text-2xl font-extrabold text-white">{student.name}</h2>
                        <p className="text-duo-muted font-bold text-sm">Student Profile</p>
                    </div>
                </div>
                <button onClick={onClose} className="p-2 hover:bg-duo-border rounded-xl transition-colors text-duo-muted">
                    <X size={24} />
                </button>
            </div>

            <div className="p-8 space-y-8">
                {/* Key Stats */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <StatCard icon={Flame} value={student.streak || 0} label="Streak" color="text-orange-500" />
                    <StatCard icon={Zap} value={student.xp || 0} label="Total XP" color="text-yellow-400" />
                    <StatCard icon={Target} value={`${student.totalAccuracy || 0}%`} label="Accuracy" color="text-duo-green" />
                </div>

                {/* Progress Analysis */}
                <div>
                    <h3 className="text-xl font-extrabold mb-4">Performance Analysis</h3>
                    <div className="bg-duo-card border-2 border-duo-border rounded-2xl p-6 space-y-6">
                        <div className="flex justify-between items-center">
                            <div className="space-y-1">
                                <div className="flex items-center gap-2 text-duo-muted font-bold text-xs uppercase tracking-widest">
                                    <Brain size={16} /> Knowledge Retention
                                </div>
                                <div className="text-3xl font-extrabold text-duo-blue">{student.retentionRate || 0}%</div>
                            </div>
                            <div className="text-right">
                                <div className="text-duo-muted font-bold text-xs uppercase tracking-widest mb-1">Current Elo</div>
                                <div className="text-2xl font-extrabold text-yellow-500">{student.elo || 800}</div>
                            </div>
                        </div>

                        <div className="pt-4 border-t-2 border-duo-border">
                            <h4 className="text-duo-muted font-bold text-xs uppercase tracking-widest mb-4">Skill Growth (ELO History)</h4>
                            <EloGraph history={student.eloHistory || []} />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
);

const buildSyntheticEloHistory = (finalElo: number): number[] => {
    const start = 800;
    const steps = 6;
    return Array.from({ length: steps }, (_, i) => {
        if (i === 0) return start;
        if (i === steps - 1) return finalElo;
        const progress = i / (steps - 1);
        const jitter = Math.round((Math.random() - 0.5) * 30);
        return Math.max(400, Math.round(start + (finalElo - start) * progress + jitter));
    });
};

const randomNormal = (mean: number, stdDev: number): number => {
    const u1 = Math.max(1e-7, Math.random());
    const u2 = Math.random();
    const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    return mean + z0 * stdDev;
};

const generateLocalSyntheticAnalytics = (count = 120): AnalyticStudent[] => {
    const raw = Array.from({ length: count }, (_, i) => {
        // Latent engagement factor correlates accuracy, streak, and XP (mirrors model.py)
        const z = randomNormal(0, 1);
        const totalAccuracy = Math.round(Math.min(100, Math.max(30, 79 + 11 * z + randomNormal(0, 7.5))) * 10) / 10;
        const clampedZ = Math.min(2.5, Math.max(-2.5, z));
        const pStop = Math.min(0.45, Math.max(0.025, 0.095 * Math.exp(-0.65 * clampedZ)));
        const u = Math.min(1 - 1e-12, Math.max(1e-12, Math.random()));
        const streak = Math.max(1, Math.min(45, Math.ceil(Math.log(1 - u) / Math.log(1 - pStop))));
        const xp = Math.max(50, Math.round(150 + streak * 45 + (totalAccuracy - 30) * 10 + randomNormal(0, 420)));

        const streakNorm = Math.min(1, Math.max(0, streak / 30)) * 100;
        const rawRetention = totalAccuracy * 0.7 + streakNorm * 0.3;
        const retentionRate = Math.round(rawRetention);
        const elo = Math.trunc(800 + (totalAccuracy - 50) * 10 + xp / 100);
        const isAtRisk = rawRetention < 60;

        return {
            id: `synth_student_${i + 1}`,
            name: `Student ${i + 1}`,
            email: `student${i + 1}@demo.classmos.app`,
            role: 'student' as const,
            joinedDate: new Date().toISOString(),
            totalAccuracy: Math.round(totalAccuracy),
            streak,
            xp,
            retentionRate,
            elo,
            eloHistory: buildSyntheticEloHistory(elo),
            is_at_risk: isAtRisk,
        };
    });

    // Assign 3 performance clusters ordered by Elo & accuracy (mirroring KMeans rank order in model.py)
    const sortedByElo = [...raw].sort((a, b) => (b.elo || 800) - (a.elo || 800));
    const topCut = Math.floor(count / 3);
    const midCut = Math.floor((2 * count) / 3);
    const categoryById = new Map<string, 'Top Performer' | 'Consistent Learner' | 'Needs Support'>();

    sortedByElo.forEach((student, idx) => {
        if (idx < topCut) categoryById.set(student.id, 'Top Performer');
        else if (idx < midCut) categoryById.set(student.id, 'Consistent Learner');
        else categoryById.set(student.id, 'Needs Support');
    });

    return raw.map((student) => ({
        ...student,
        category: categoryById.get(student.id) || 'Consistent Learner',
    }));
};

const CourseAnalyticsScreen: React.FC<CourseAnalyticsScreenProps> = ({ course, onBack }) => {
    const [students, setStudents] = useState<User[]>([]);
    const [analyticStudents, setAnalyticStudents] = useState<AnalyticStudent[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedStudent, setSelectedStudent] = useState<User | null>(null);

    // Synthesized Data Toggle State
    const [useSyntheticData, setUseSyntheticData] = useState(false);
    const [syntheticStudents, setSyntheticStudents] = useState<AnalyticStudent[]>([]);
    const [syntheticLoading, setSyntheticLoading] = useState(false);
    const [syntheticSource, setSyntheticSource] = useState<'backend' | 'local' | null>(null);

    const normalizeBackendStudent = (s: any): AnalyticStudent => {
        const elo = Math.round(s.elo ?? 800);
        const retention = Math.round(s.retentionRate ?? s.retention_rate ?? 0);
        return {
            id: s.id,
            name: s.name || 'Student',
            email: '',
            role: 'student',
            joinedDate: '',
            totalAccuracy: Math.round(s.totalAccuracy ?? 0),
            streak: s.streak ?? 0,
            xp: s.xp ?? 0,
            elo,
            retentionRate: retention,
            eloHistory: s.eloHistory || buildSyntheticEloHistory(elo),
            category: s.category,
            is_at_risk: Boolean(s.is_at_risk),
        };
    };

    const fetchAnalytics = async () => {
        try {
            const res = await fetch(`${API_BASE_URL}/analytics`);
            const data = await res.json();
            if (data.status === 'success' && Array.isArray(data.students)) {
                setAnalyticStudents(data.students.map(normalizeBackendStudent));
            }
        } catch (e) {
            console.error("Failed to fetch analytics", e);
        }
    };

    const loadSyntheticAnalytics = async () => {
        setSyntheticLoading(true);
        try {
            const res = await fetch(`${API_BASE_URL}/analytics?synthetic=true`);
            if (res.ok) {
                const data = await res.json();
                if (data.status === 'success' && Array.isArray(data.students) && data.students.length > 0) {
                    setSyntheticStudents(data.students.map(normalizeBackendStudent));
                    setSyntheticSource('backend');
                    setSyntheticLoading(false);
                    return;
                }
            }
        } catch {
            // Backend unreachable (e.g. static Vercel demo) - use client-side synthetic generator
        }

        setSyntheticStudents(generateLocalSyntheticAnalytics(120));
        setSyntheticSource('local');
        setSyntheticLoading(false);
    };

    const handleToggleSynthetic = async () => {
        if (useSyntheticData) {
            setUseSyntheticData(false);
            return;
        }
        setUseSyntheticData(true);
        if (syntheticStudents.length === 0) {
            await loadSyntheticAnalytics();
        }
    };

    useEffect(() => {
        const fetchStudents = async () => {
            if (course) {
                const data = await db.users.getStudentsByCourse(course.id);
                setStudents(data);
            } else {
                setStudents([]);
            }
            setLoading(false);
        };

        fetchStudents();
        fetchAnalytics();

        const interval = setInterval(fetchAnalytics, 30 * 60 * 1000); // 30 mins
        return () => clearInterval(interval);
    }, [course]);

    const displayedStudents: AnalyticStudent[] = useSyntheticData ? syntheticStudents : students;
    const displayedAnalyticStudents: AnalyticStudent[] = useSyntheticData ? syntheticStudents : analyticStudents;

    // Derived Stats
    const avgAccuracy = displayedStudents.length > 0
        ? Math.round(displayedStudents.reduce((acc, s) => acc + (s.totalAccuracy || 0), 0) / displayedStudents.length)
        : 0;

    const avgXP = displayedStudents.length > 0
        ? Math.round(displayedStudents.reduce((acc, s) => acc + (s.xp || 0), 0) / displayedStudents.length)
        : 0;

    if (loading) {
        return (
            <div className="min-h-screen bg-duo-bg flex items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-t-4 border-b-4 border-duo-green"></div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-duo-bg text-white pb-20">
            {/* Header */}
            <div className="sticky top-0 z-30 bg-duo-bg/95 backdrop-blur-sm border-b-2 border-duo-border px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                    <button
                        onClick={onBack}
                        className="p-2 hover:bg-duo-border rounded-xl transition-colors text-duo-muted hover:text-white shrink-0"
                    >
                        <ArrowLeft size={24} strokeWidth={3} />
                    </button>
                    <div className="min-w-0">
                        <h1 className="text-lg sm:text-xl font-extrabold text-white truncate">
                            {course ? course.title : 'Analytics Dashboard'}
                        </h1>
                        <p className="text-xs font-bold text-duo-muted uppercase tracking-widest">
                            {useSyntheticData ? 'Synthesized Data Mode' : 'Analytics Dashboard'}
                        </p>
                    </div>
                </div>

                {/* Synthesized Data Toggle Button */}
                <div className="flex items-center gap-2 shrink-0">
                    {useSyntheticData && (
                        <button
                            type="button"
                            onClick={loadSyntheticAnalytics}
                            disabled={syntheticLoading}
                            title="Regenerate synthesized dataset"
                            className="p-2.5 rounded-xl border-2 border-duo-border bg-duo-card hover:bg-duo-border/60 text-duo-muted hover:text-white transition-colors disabled:opacity-50"
                        >
                            <RefreshCw size={16} className={syntheticLoading ? 'animate-spin' : ''} />
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={handleToggleSynthetic}
                        disabled={syntheticLoading}
                        aria-pressed={useSyntheticData}
                        className={`px-3.5 py-2 rounded-xl border-2 font-extrabold text-xs uppercase tracking-wider flex items-center gap-2 transition-all ${
                            useSyntheticData
                                ? 'bg-duo-green/15 border-duo-green text-duo-green hover:bg-duo-green/25'
                                : 'bg-duo-card border-duo-border text-duo-muted hover:text-white hover:border-duo-blue/60'
                        }`}
                    >
                        <FlaskConical size={16} />
                        <span>Synthesized Data: {useSyntheticData ? 'ON' : 'OFF'}</span>
                    </button>
                </div>
            </div>

            {!course && !useSyntheticData ? (
                <div className="max-w-2xl mx-auto p-6 mt-10">
                    <div className="bg-duo-card border-2 border-duo-border rounded-3xl p-8 text-center space-y-6">
                        <div className="w-16 h-16 rounded-2xl bg-duo-blue/15 border-2 border-duo-blue/30 flex items-center justify-center mx-auto">
                            <FlaskConical size={32} className="text-duo-blue" />
                        </div>
                        <div className="space-y-2">
                            <h2 className="text-2xl font-extrabold text-white">No Active Course Selected</h2>
                            <p className="text-duo-muted font-bold text-sm">
                                Create a course to track live students, or turn on synthesized data to preview the ML analytics dashboard immediately.
                            </p>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-3 justify-center">
                            <button
                                type="button"
                                onClick={handleToggleSynthetic}
                                className="px-6 py-3 bg-duo-green hover:bg-duo-greenHover text-white font-extrabold rounded-xl border-b-4 border-green-700 active:border-b-0 active:translate-y-1 transition-all uppercase tracking-widest text-xs flex items-center justify-center gap-2"
                            >
                                <FlaskConical size={16} />
                                Turn On Synthesized Data
                            </button>
                            <button
                                type="button"
                                onClick={onBack}
                                className="px-6 py-3 bg-duo-bg hover:bg-duo-border text-white font-extrabold rounded-xl border-2 border-duo-border transition-all uppercase tracking-widest text-xs"
                            >
                                Create / Manage Course
                            </button>
                        </div>
                    </div>
                </div>
            ) : (
            <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-8">
                {useSyntheticData && (
                    <div className="bg-duo-green/10 border-2 border-duo-green/30 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 text-sm font-bold text-duo-green">
                            <FlaskConical size={18} className="shrink-0" />
                            <span>
                                Viewing synthesized student analytics ({syntheticStudents.length} students
                                {syntheticSource === 'backend' ? ' via FastAPI ML pipeline' : ' generated in-browser'}).
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setUseSyntheticData(false)}
                            className="text-xs font-extrabold uppercase tracking-wider text-duo-muted hover:text-white transition-colors"
                        >
                            Switch to Live Data
                        </button>
                    </div>
                )}

                {/* Overview Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <StatCard icon={Users} value={displayedStudents.length} label="Total Students" color="text-duo-blue" />
                    <StatCard icon={Target} value={`${avgAccuracy}%`} label="Class Accuracy" color="text-duo-green" />
                    <StatCard icon={Zap} value={avgXP} label="Avg XP / Student" color="text-yellow-400" />
                </div>

                {/* Leaderboard Table */}
                <div>
                    <div className="flex items-center justify-between gap-2 mb-4">
                        <h2 className="text-xl font-extrabold flex items-center gap-2">
                            <TrendingUp /> Student Performance
                        </h2>
                        {useSyntheticData && displayedStudents.length > 25 && (
                            <span className="text-xs font-bold text-duo-muted uppercase tracking-wider">
                                Showing Top 25 of {displayedStudents.length}
                            </span>
                        )}
                    </div>
                    <div className="bg-duo-card border-2 border-duo-border rounded-3xl overflow-hidden shadow-xl">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left">
                                <thead className="bg-duo-border/30 border-b-2 border-duo-border">
                                    <tr>
                                        <th className="p-4 text-duo-muted font-bold text-xs uppercase tracking-widest">Rank</th>
                                        <th className="p-4 text-duo-muted font-bold text-xs uppercase tracking-widest">Student</th>
                                        <th className="p-4 text-duo-muted font-bold text-xs uppercase tracking-widest">XP</th>
                                        <th className="p-4 text-duo-muted font-bold text-xs uppercase tracking-widest">Accuracy</th>
                                        <th className="p-4 text-duo-muted font-bold text-xs uppercase tracking-widest">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y-2 divide-duo-border">
                                    {[...displayedStudents]
                                        .sort((a, b) => (b.xp || 0) - (a.xp || 0))
                                        .slice(0, useSyntheticData ? 25 : displayedStudents.length)
                                        .map((student, index) => {
                                            const analyticInfo = displayedAnalyticStudents.find(a => a.id === student.id);
                                            return (
                                        <tr
                                            key={student.id}
                                            onClick={() => setSelectedStudent(student)}
                                            className="hover:bg-duo-border/30 transition-colors cursor-pointer group"
                                        >
                                            <td className="p-4 font-bold text-duo-muted w-16">#{index + 1}</td>
                                            <td className="p-4">
                                                <div className="flex items-center gap-3 flex-wrap">
                                                    <div className="w-10 h-10 rounded-full border border-duo-border bg-duo-bg overflow-hidden shrink-0">
                                                        {student.avatarUrl ? (
                                                            <img
                                                                src={student.avatarUrl}
                                                                className="w-full h-full object-cover"
                                                                alt="avatar"
                                                            />
                                                        ) : (
                                                            <div className="w-full h-full bg-duo-blue flex items-center justify-center text-white font-bold uppercase text-sm">
                                                                {student.name.charAt(0)}
                                                            </div>
                                                        )}
                                                    </div>
                                                    <span className="font-bold text-white group-hover:text-duo-blue transition-colors">
                                                        {student.name}
                                                    </span>
                                                    {/* Risk Indicator */}
                                                    {analyticInfo?.is_at_risk && (
                                                        <span className="bg-red-500/10 text-red-500 text-[10px] font-extrabold uppercase tracking-widest px-2 py-1 rounded border border-red-500/20">
                                                            ⚠️ At Risk
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="p-4 font-bold text-yellow-400">{student.xp || 0}</td>
                                            <td className="p-4 font-bold text-duo-green">{student.totalAccuracy || 0}%</td>
                                            <td className="p-4">
                                                <button className="text-xs font-extrabold uppercase tracking-widest bg-duo-border/50 hover:bg-duo-blue hover:text-white px-3 py-2 rounded-lg transition-all text-duo-muted">
                                                    View
                                                </button>
                                            </td>
                                        </tr>
                                            );
                                        })}
                                    {displayedStudents.length === 0 && (
                                        <tr>
                                            <td colSpan={5} className="p-8 text-center text-duo-muted font-bold">
                                                No students enrolled yet. Share your course code or turn on Synthesized Data!
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                {/* Scatter Plot */}
                <div>
                    <h2 className="text-xl font-extrabold mb-4 flex items-center gap-2">
                        <Target /> Performance Distribution
                    </h2>
                    <div className="bg-duo-card border-2 border-duo-border rounded-3xl p-4 sm:p-6 shadow-xl">
                        <AnalyticsScatterPlot students={displayedAnalyticStudents} />
                    </div>
                </div>
            </div>
            )}

            {selectedStudent && (
                <StudentDetailModal
                    student={selectedStudent}
                    onClose={() => setSelectedStudent(null)}
                />
            )}
        </div>
    );
};

export default CourseAnalyticsScreen;
