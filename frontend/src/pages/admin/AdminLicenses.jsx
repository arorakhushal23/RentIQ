import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
    IdCard,
    Search,
    Filter,
    RefreshCw,
    CheckCircle2,
    XCircle,
    Clock,
    AlertTriangle,
    ShieldCheck,
    Eye,
    Download,
    History,
    ClipboardList,
    FileText,
    ChevronLeft,
    ChevronRight,
    X,
    RotateCcw,
    ExternalLink
} from 'lucide-react';
import axiosInstance from '../../api/axiosInstance';
import Loader from '../../components/common/Loader';
import './AdminLicenses.css';

const PAGE_SIZE = 10;

const STANDARD_CLASSES = ['LMV', 'MCWG', 'MCWOG', 'HMV', 'TRANSPORT'];

function formatDate(dateVal) {
    if (!dateVal) return '—';
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
    });
}

function formatDateTime(dateVal) {
    if (!dateVal) return '—';
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

function getDaysUntilExpiry(expiryDate) {
    if (!expiryDate) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const exp = new Date(expiryDate);
    exp.setHours(0, 0, 0, 0);
    if (Number.isNaN(exp.getTime())) return null;
    return Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function getStatusMeta(status) {
    const normalized = String(status || 'pending').toLowerCase();
    switch (normalized) {
        case 'verified':
            return { key: 'verified', label: 'Verified', icon: CheckCircle2 };
        case 'rejected':
            return { key: 'rejected', label: 'Rejected', icon: XCircle };
        case 'expired':
            return { key: 'expired', label: 'Expired', icon: AlertTriangle };
        default:
            return { key: 'pending', label: 'Pending', icon: Clock };
    }
}

function getInitials(name) {
    if (!name || !String(name).trim()) return 'DR';
    const parts = String(name).trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function AdminLicenses() {
    const [licenses, setLicenses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState('');
    const [bannerNotice, setBannerNotice] = useState(null);

    // Filter & Pagination state
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [classFilter, setClassFilter] = useState('all');
    const [currentPage, setCurrentPage] = useState(1);

    // Review Modal state
    const [selectedLicense, setSelectedLicense] = useState(null);
    const [activeTab, setActiveTab] = useState('dossier');
    const [approvalRemarks, setApprovalRemarks] = useState('');
    const [rejectRemarks, setRejectRemarks] = useState('');
    const [actionLoading, setActionLoading] = useState(false);
    const [modalFeedback, setModalFeedback] = useState(null);

    // Document inline preview blobs
    const [docPreviews, setDocPreviews] = useState({
        front: { url: null, type: null, loading: false, error: '' },
        back: { url: null, type: null, loading: false, error: '' }
    });
    const previewUrlsRef = useRef([]);

    // Modal History & Audit Logs
    const [historyList, setHistoryList] = useState([]);
    const [auditLogs, setAuditLogs] = useState([]);
    const [tabLoading, setTabLoading] = useState(false);

    const revokePreviewUrls = useCallback(() => {
        previewUrlsRef.current.forEach((url) => {
            try {
                window.URL.revokeObjectURL(url);
            } catch {
                // ignore
            }
        });
        previewUrlsRef.current = [];
    }, []);

    useEffect(() => {
        return () => revokePreviewUrls();
    }, [revokePreviewUrls]);

    const fetchLicenses = useCallback(async ({ silent = false } = {}) => {
        try {
            if (silent) {
                setRefreshing(true);
            } else {
                setLoading(true);
            }
            setError('');
            const res = await axiosInstance.get('/admin/licenses');
            setLicenses(Array.isArray(res.data) ? res.data : []);
        } catch (err) {
            console.error('Error fetching admin licenses:', err);
            setError(err.response?.data?.message || 'Failed to load customer driving licences.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        fetchLicenses();
    }, [fetchLicenses]);

    // Auto-clear top notice after 5s
    useEffect(() => {
        if (!bannerNotice) return;
        const timer = setTimeout(() => setBannerNotice(null), 5000);
        return () => clearTimeout(timer);
    }, [bannerNotice]);

    // Compute 5 live statistics cards from full dataset
    const stats = useMemo(() => {
        const counts = {
            total: licenses.length,
            pending: 0,
            verified: 0,
            rejected: 0,
            expired: 0
        };
        licenses.forEach((lic) => {
            const st = String(lic.verification_status || 'pending').toLowerCase();
            if (st === 'pending') counts.pending += 1;
            else if (st === 'verified') counts.verified += 1;
            else if (st === 'rejected') counts.rejected += 1;
            else if (st === 'expired') counts.expired += 1;
        });
        return counts;
    }, [licenses]);

    // Build dynamic licence class filter options
    const availableClasses = useMemo(() => {
        const set = new Set(STANDARD_CLASSES);
        licenses.forEach((lic) => {
            if (lic.vehicle_class) {
                set.add(String(lic.vehicle_class).trim().toUpperCase());
            }
        });
        return Array.from(set);
    }, [licenses]);

    // Filter dataset client-side so KPI cards and search stay synchronized
    const filteredLicenses = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return licenses.filter((lic) => {
            const st = String(lic.verification_status || 'pending').toLowerCase();
            const matchesStatus = statusFilter === 'all' || st === statusFilter;

            const licClass = String(lic.vehicle_class || '').trim().toUpperCase();
            const matchesClass = classFilter === 'all' || licClass === classFilter;

            const matchesSearch =
                !q ||
                String(lic.customer_name || '').toLowerCase().includes(q) ||
                String(lic.customer_email || '').toLowerCase().includes(q) ||
                String(lic.full_license_number || '').toLowerCase().includes(q) ||
                String(lic.masked_license_number || '').toLowerCase().includes(q) ||
                String(lic.holder_name || '').toLowerCase().includes(q);

            return matchesStatus && matchesClass && matchesSearch;
        });
    }, [licenses, statusFilter, classFilter, searchQuery]);

    // Reset page when filters change
    useEffect(() => {
        setCurrentPage(1);
    }, [statusFilter, classFilter, searchQuery]);

    const totalPages = Math.max(1, Math.ceil(filteredLicenses.length / PAGE_SIZE));
    const safePage = Math.min(currentPage, totalPages);

    const paginatedLicenses = useMemo(() => {
        const start = (safePage - 1) * PAGE_SIZE;
        return filteredLicenses.slice(start, start + PAGE_SIZE);
    }, [filteredLicenses, safePage]);

    const hasActiveFilters = Boolean(
        searchQuery.trim() || statusFilter !== 'all' || classFilter !== 'all'
    );

    const handleClearFilters = () => {
        setSearchQuery('');
        setStatusFilter('all');
        setClassFilter('all');
        setCurrentPage(1);
    };

    // Load inline document previews (front & back) cleanly with JWT auth
    const loadDocumentPreviews = useCallback(
        async (lic) => {
            revokePreviewUrls();
            if (!lic) return;

            const loadSide = async (side, exists) => {
                if (!exists) {
                    setDocPreviews((prev) => ({
                        ...prev,
                        [side]: { url: null, type: null, loading: false, error: 'Not uploaded' }
                    }));
                    return;
                }

                setDocPreviews((prev) => ({
                    ...prev,
                    [side]: { url: null, type: null, loading: true, error: '' }
                }));

                try {
                    const res = await axiosInstance.get(
                        `/admin/licenses/${lic.id}/document/${side}`,
                        { responseType: 'blob' }
                    );
                    const contentType = res.headers['content-type'] || res.data?.type || 'image/jpeg';
                    const blob = new Blob([res.data], { type: contentType });
                    const url = window.URL.createObjectURL(blob);
                    previewUrlsRef.current.push(url);

                    setDocPreviews((prev) => ({
                        ...prev,
                        [side]: { url, type: contentType, loading: false, error: '' }
                    }));
                } catch (err) {
                    console.error(`Failed loading ${side} preview:`, err);
                    setDocPreviews((prev) => ({
                        ...prev,
                        [side]: {
                            url: null,
                            type: null,
                            loading: false,
                            error: 'Unable to load preview'
                        }
                    }));
                }
            };

            await Promise.all([
                loadSide('front', lic.has_front),
                loadSide('back', lic.has_back)
            ]);
        },
        [revokePreviewUrls]
    );

    const loadModalTabContent = useCallback(async (licId, tabName) => {
        if (!licId || tabName === 'dossier') return;
        try {
            setTabLoading(true);
            if (tabName === 'history') {
                const res = await axiosInstance.get(`/admin/licenses/${licId}/history`);
                setHistoryList(Array.isArray(res.data) ? res.data : []);
            } else if (tabName === 'audit') {
                const res = await axiosInstance.get(`/admin/licenses/${licId}/verification-logs`);
                setAuditLogs(Array.isArray(res.data) ? res.data : []);
            }
        } catch (err) {
            console.error(`Failed loading ${tabName}:`, err);
        } finally {
            setTabLoading(false);
        }
    }, []);

    const openReviewModal = (lic, initialTab = 'dossier') => {
        setSelectedLicense(lic);
        setActiveTab(initialTab);
        setApprovalRemarks('');
        setRejectRemarks('');
        setModalFeedback(null);
        setHistoryList([]);
        setAuditLogs([]);
        loadDocumentPreviews(lic);
        if (initialTab !== 'dossier') {
            loadModalTabContent(lic.id, initialTab);
        }
    };

    const closeReviewModal = () => {
        revokePreviewUrls();
        setSelectedLicense(null);
        setModalFeedback(null);
        setDocPreviews({
            front: { url: null, type: null, loading: false, error: '' },
            back: { url: null, type: null, loading: false, error: '' }
        });
    };

    const handleTabSwitch = (tab) => {
        setActiveTab(tab);
        if (selectedLicense && tab !== 'dossier') {
            loadModalTabContent(selectedLicense.id, tab);
        }
    };

    const handleDownloadDoc = async (licId, side, customerName) => {
        try {
            const res = await axiosInstance.get(`/admin/licenses/${licId}/document/${side}`, {
                responseType: 'blob'
            });
            const contentType = res.headers['content-type'] || 'application/octet-stream';
            const ext = contentType.includes('pdf') ? 'pdf' : contentType.includes('png') ? 'png' : 'jpg';
            const url = window.URL.createObjectURL(new Blob([res.data], { type: contentType }));
            const link = document.createElement('a');
            const safeName = String(customerName || 'customer').replace(/[^a-z0-9]/gi, '_').toLowerCase();
            link.href = url;
            link.download = `licence_${licId}_${safeName}_${side}.${ext}`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
        } catch (err) {
            console.error('Download error:', err);
            setModalFeedback({
                type: 'error',
                message: `Failed to download ${side} document.`
            });
        }
    };

    const handleDownloadHistoryDoc = async (historyId, versionNumber, side) => {
        try {
            const res = await axiosInstance.get(
                `/admin/licenses/history/${historyId}/document/${side}`,
                { responseType: 'blob' }
            );
            const contentType = res.headers['content-type'] || 'application/octet-stream';
            const ext = contentType.includes('pdf') ? 'pdf' : contentType.includes('png') ? 'png' : 'jpg';
            const url = window.URL.createObjectURL(new Blob([res.data], { type: contentType }));
            const link = document.createElement('a');
            link.href = url;
            link.download = `archived_v${versionNumber}_${side}.${ext}`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
        } catch (err) {
            console.error('Archived download error:', err);
            setModalFeedback({
                type: 'error',
                message: 'Failed to download archived document.'
            });
        }
    };

    const refreshModalAfterMutation = async (licenseId, successMsg) => {
        const res = await axiosInstance.get('/admin/licenses');
        const updatedList = Array.isArray(res.data) ? res.data : [];
        setLicenses(updatedList);
        const refreshedItem = updatedList.find((item) => item.id === licenseId);
        if (refreshedItem) {
            setSelectedLicense(refreshedItem);
        }
        setModalFeedback({ type: 'success', message: successMsg });
        setBannerNotice({ type: 'success', message: successMsg });
        loadModalTabContent(licenseId, 'audit');
    };

    const handleApprove = async () => {
        if (!selectedLicense || actionLoading) return;
        try {
            setActionLoading(true);
            setModalFeedback(null);
            await axiosInstance.patch(`/admin/licenses/${selectedLicense.id}/verify`, {
                remarks: approvalRemarks.trim() || undefined
            });
            setApprovalRemarks('');
            await refreshModalAfterMutation(
                selectedLicense.id,
                `Driving licence for ${selectedLicense.customer_name} has been verified.`
            );
        } catch (err) {
            setModalFeedback({
                type: 'error',
                message: err.response?.data?.message || 'Failed to verify driving licence.'
            });
        } finally {
            setActionLoading(false);
        }
    };

    const handleReject = async () => {
        if (!selectedLicense || actionLoading) return;
        const reason = rejectRemarks.trim();
        if (!reason) {
            setModalFeedback({
                type: 'error',
                message: 'Please provide clear rejection remarks so the customer knows what to fix.'
            });
            return;
        }
        try {
            setActionLoading(true);
            setModalFeedback(null);
            await axiosInstance.patch(`/admin/licenses/${selectedLicense.id}/reject`, {
                rejection_reason: reason
            });
            setRejectRemarks('');
            await refreshModalAfterMutation(
                selectedLicense.id,
                `Driving licence for ${selectedLicense.customer_name} was rejected with remarks.`
            );
        } catch (err) {
            setModalFeedback({
                type: 'error',
                message: err.response?.data?.message || 'Failed to reject driving licence.'
            });
        } finally {
            setActionLoading(false);
        }
    };

    if (loading) {
        return <Loader text="Loading customer driving licences..." />;
    }

    const startRowIndex = filteredLicenses.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
    const endRowIndex = Math.min(safePage * PAGE_SIZE, filteredLicenses.length);

    return (
        <main className="admin-licenses-page">
            <div className="admin-licenses-container">
                {/* 1. PAGE HEADER */}
                <header className="admin-licenses-header">
                    <div className="licenses-header-left">
                        <div className="licenses-eyebrow">
                            <ShieldCheck size={14} />
                            <span>Regulatory Compliance & KYC Verification</span>
                        </div>
                        <h1>Customer Driving Licences</h1>
                        <p className="licenses-header-subtitle">
                            Verify customer driving credentials, inspect uploaded front/back documents, enforce expiry &amp; vehicle class compliance, and maintain full audit traceability.
                        </p>
                    </div>

                    <div className="licenses-header-right">
                        <div className="header-summary-badges">
                            <div className="header-pill pill-total">
                                <span>Total Submissions</span>
                                <strong>{stats.total}</strong>
                            </div>
                            <div className={`header-pill pill-pending ${stats.pending > 0 ? 'has-action' : ''}`}>
                                <span>Pending Review</span>
                                <strong>{stats.pending}</strong>
                            </div>
                        </div>

                        <button
                            type="button"
                            className="licenses-refresh-btn"
                            onClick={() => fetchLicenses({ silent: true })}
                            disabled={refreshing}
                            title="Reload licence submissions"
                        >
                            <RefreshCw size={16} className={refreshing ? 'spin-icon' : ''} />
                            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
                        </button>
                    </div>
                </header>

                {/* Top Alert Banner */}
                {bannerNotice && (
                    <div className={`licenses-banner banner-${bannerNotice.type}`} role="status">
                        <div className="banner-content">
                            {bannerNotice.type === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
                            <span>{bannerNotice.message}</span>
                        </div>
                        <button type="button" className="banner-close" onClick={() => setBannerNotice(null)} aria-label="Dismiss message">
                            <X size={16} />
                        </button>
                    </div>
                )}

                {error && (
                    <div className="licenses-banner banner-error" role="alert">
                        <div className="banner-content">
                            <AlertTriangle size={18} />
                            <span>{error}</span>
                        </div>
                        <button type="button" className="retry-inline-btn" onClick={() => fetchLicenses()}>
                            Retry
                        </button>
                    </div>
                )}

                {/* 2. FIVE LIVE STATISTICS CARDS */}
                <section className="licenses-kpi-grid" aria-label="Driving licence statistics">
                    <button
                        type="button"
                        className={`lic-kpi-card kpi-total ${statusFilter === 'all' ? 'active' : ''}`}
                        onClick={() => setStatusFilter('all')}
                    >
                        <div className="kpi-top-row">
                            <span className="kpi-title">Total Submissions</span>
                            <span className="kpi-badge-icon icon-blue">
                                <IdCard size={18} />
                            </span>
                        </div>
                        <div className="kpi-metric">{stats.total}</div>
                        <div className="kpi-caption">All customer KYC records</div>
                    </button>

                    <button
                        type="button"
                        className={`lic-kpi-card kpi-pending ${statusFilter === 'pending' ? 'active' : ''}`}
                        onClick={() => setStatusFilter('pending')}
                    >
                        <div className="kpi-top-row">
                            <span className="kpi-title">Pending Verification</span>
                            <span className="kpi-badge-icon icon-amber">
                                <Clock size={18} />
                            </span>
                        </div>
                        <div className="kpi-metric">{stats.pending}</div>
                        <div className="kpi-caption">Awaiting compliance sign-off</div>
                    </button>

                    <button
                        type="button"
                        className={`lic-kpi-card kpi-verified ${statusFilter === 'verified' ? 'active' : ''}`}
                        onClick={() => setStatusFilter('verified')}
                    >
                        <div className="kpi-top-row">
                            <span className="kpi-title">Verified Licences</span>
                            <span className="kpi-badge-icon icon-green">
                                <CheckCircle2 size={18} />
                            </span>
                        </div>
                        <div className="kpi-metric">{stats.verified}</div>
                        <div className="kpi-caption">Authorized for active rentals</div>
                    </button>

                    <button
                        type="button"
                        className={`lic-kpi-card kpi-rejected ${statusFilter === 'rejected' ? 'active' : ''}`}
                        onClick={() => setStatusFilter('rejected')}
                    >
                        <div className="kpi-top-row">
                            <span className="kpi-title">Rejected Licences</span>
                            <span className="kpi-badge-icon icon-red">
                                <XCircle size={18} />
                            </span>
                        </div>
                        <div className="kpi-metric">{stats.rejected}</div>
                        <div className="kpi-caption">Requires customer resubmission</div>
                    </button>

                    <button
                        type="button"
                        className={`lic-kpi-card kpi-expired ${statusFilter === 'expired' ? 'active' : ''}`}
                        onClick={() => setStatusFilter('expired')}
                    >
                        <div className="kpi-top-row">
                            <span className="kpi-title">Expired Licences</span>
                            <span className="kpi-badge-icon icon-orange">
                                <AlertTriangle size={18} />
                            </span>
                        </div>
                        <div className="kpi-metric">{stats.expired}</div>
                        <div className="kpi-caption">Validity elapsed — renewal needed</div>
                    </button>
                </section>

                {/* 3. SEARCH & FILTERS TOOLBAR */}
                <section className="licenses-toolbar-card" aria-label="Search and filter licences">
                    <div className="toolbar-controls-row">
                        <div className="toolbar-search-box">
                            <Search size={17} className="search-field-icon" aria-hidden="true" />
                            <input
                                type="search"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search by customer name, email, or licence number..."
                                aria-label="Search customer driving licences"
                            />
                        </div>

                        <div className="toolbar-select-group">
                            <div className="filter-control">
                                <label htmlFor="lic-status-filter">
                                    <Filter size={13} /> Status
                                </label>
                                <select
                                    id="lic-status-filter"
                                    value={statusFilter}
                                    onChange={(e) => setStatusFilter(e.target.value)}
                                >
                                    <option value="all">All Statuses ({stats.total})</option>
                                    <option value="pending">Pending ({stats.pending})</option>
                                    <option value="verified">Verified ({stats.verified})</option>
                                    <option value="rejected">Rejected ({stats.rejected})</option>
                                    <option value="expired">Expired ({stats.expired})</option>
                                </select>
                            </div>

                            <div className="filter-control">
                                <label htmlFor="lic-class-filter">
                                    <IdCard size={13} /> Licence Class
                                </label>
                                <select
                                    id="lic-class-filter"
                                    value={classFilter}
                                    onChange={(e) => setClassFilter(e.target.value)}
                                >
                                    <option value="all">All Classes</option>
                                    {availableClasses.map((cls) => (
                                        <option key={cls} value={cls}>
                                            {cls}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {hasActiveFilters && (
                                <button
                                    type="button"
                                    className="clear-filters-btn"
                                    onClick={handleClearFilters}
                                    title="Reset all filters"
                                >
                                    <RotateCcw size={14} />
                                    <span>Clear Filters</span>
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="toolbar-meta-row">
                        <span>
                            Showing <strong>{startRowIndex}–{endRowIndex}</strong> of <strong>{filteredLicenses.length}</strong> matching {filteredLicenses.length === 1 ? 'record' : 'records'}
                            {hasActiveFilters && ` (filtered from ${stats.total} total)`}
                        </span>
                    </div>
                </section>

                {/* 4. LICENCE RECORDS TABLE */}
                <section className="licenses-table-card">
                    {filteredLicenses.length === 0 ? (
                        <div className="licenses-empty-state">
                            <div className="empty-icon-wrap">
                                <IdCard size={34} />
                            </div>
                            <h3>{hasActiveFilters ? 'No matching driving licences' : 'No driving licence submissions yet'}</h3>
                            <p>
                                {hasActiveFilters
                                    ? 'Try adjusting your search query, status filter, or licence class selection.'
                                    : 'Customer driving licence uploads for KYC verification will appear here once submitted.'}
                            </p>
                            {hasActiveFilters && (
                                <button type="button" className="empty-reset-btn" onClick={handleClearFilters}>
                                    <RotateCcw size={15} />
                                    <span>Clear Filters</span>
                                </button>
                            )}
                        </div>
                    ) : (
                        <>
                            <div className="licenses-table-wrapper">
                                <table className="licenses-table">
                                    <thead>
                                        <tr>
                                            <th>Customer</th>
                                            <th>Licence Number</th>
                                            <th>Licence Class</th>
                                            <th>Submission Date</th>
                                            <th>Expiry Date</th>
                                            <th>Status</th>
                                            <th>Documents</th>
                                            <th>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {paginatedLicenses.map((lic) => {
                                            const statusMeta = getStatusMeta(lic.verification_status);
                                            const StatusIcon = statusMeta.icon;
                                            const daysLeft = getDaysUntilExpiry(lic.expiry_date);
                                            const isExpiringSoon = daysLeft !== null && daysLeft >= 0 && daysLeft <= 30;
                                            const isExpiredDate = daysLeft !== null && daysLeft < 0;

                                            return (
                                                <tr key={lic.id} className={`lic-row row-${statusMeta.key}`}>
                                                    <td>
                                                        <div className="lic-customer-cell">
                                                            <div className="lic-avatar" aria-hidden="true">
                                                                {getInitials(lic.customer_name)}
                                                            </div>
                                                            <div className="lic-customer-meta">
                                                                <strong>{lic.customer_name || 'Customer'}</strong>
                                                                <span>{lic.customer_email || '—'}</span>
                                                            </div>
                                                        </div>
                                                    </td>

                                                    <td>
                                                        <div className="lic-number-cell">
                                                            <span className="lic-number-code">
                                                                {lic.full_license_number || lic.masked_license_number}
                                                            </span>
                                                            <small className="lic-version-tag">
                                                                Version v{lic.version || 1}
                                                            </small>
                                                        </div>
                                                    </td>

                                                    <td>
                                                        <span className="lic-class-badge">
                                                            {String(lic.vehicle_class || 'LMV').toUpperCase()}
                                                        </span>
                                                    </td>

                                                    <td>
                                                        <div className="lic-date-cell">
                                                            <span>{formatDate(lic.updated_at || lic.created_at)}</span>
                                                            <small>Submitted</small>
                                                        </div>
                                                    </td>

                                                    <td>
                                                        <div className="lic-expiry-cell">
                                                            <span className={isExpiredDate ? 'expiry-past' : isExpiringSoon ? 'expiry-soon' : ''}>
                                                                {formatDate(lic.expiry_date)}
                                                            </span>
                                                            {isExpiredDate ? (
                                                                <small className="expiry-hint past">Expired</small>
                                                            ) : isExpiringSoon ? (
                                                                <small className="expiry-hint soon">{daysLeft}d left</small>
                                                            ) : (
                                                                <small className="expiry-hint ok">Valid window</small>
                                                            )}
                                                        </div>
                                                    </td>

                                                    <td>
                                                        <span className={`lic-status-badge status-${statusMeta.key}`}>
                                                            <StatusIcon size={13} />
                                                            <span>{statusMeta.label}</span>
                                                        </span>
                                                    </td>

                                                    <td>
                                                        <div className="lic-docs-cell">
                                                            <button
                                                                type="button"
                                                                className={`doc-mini-btn ${lic.has_front ? 'available' : 'missing'}`}
                                                                disabled={!lic.has_front}
                                                                onClick={() => openReviewModal(lic, 'dossier')}
                                                                title={lic.has_front ? 'Preview Front Side' : 'Front document not uploaded'}
                                                            >
                                                                <FileText size={13} />
                                                                <span>Front</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className={`doc-mini-btn ${lic.has_back ? 'available' : 'missing'}`}
                                                                disabled={!lic.has_back}
                                                                onClick={() => openReviewModal(lic, 'dossier')}
                                                                title={lic.has_back ? 'Preview Back Side' : 'Back document not uploaded'}
                                                            >
                                                                <FileText size={13} />
                                                                <span>Back</span>
                                                            </button>
                                                        </div>
                                                    </td>

                                                    <td>
                                                        <div className="lic-actions-cell">
                                                            <button
                                                                type="button"
                                                                className="lic-review-btn"
                                                                onClick={() => openReviewModal(lic, 'dossier')}
                                                            >
                                                                <Eye size={14} />
                                                                <span>Review</span>
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            {/* Pagination Controls */}
                            <div className="licenses-pagination">
                                <span className="pagination-info">
                                    Page <strong>{safePage}</strong> of <strong>{totalPages}</strong>
                                </span>

                                <div className="pagination-buttons">
                                    <button
                                        type="button"
                                        className="page-nav-btn"
                                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                        disabled={safePage <= 1}
                                    >
                                        <ChevronLeft size={16} />
                                        <span>Prev</span>
                                    </button>

                                    {Array.from({ length: totalPages }, (_, idx) => idx + 1)
                                        .filter((page) => {
                                            if (totalPages <= 5) return true;
                                            return Math.abs(page - safePage) <= 1 || page === 1 || page === totalPages;
                                        })
                                        .map((page, index, arr) => {
                                            const prev = arr[index - 1];
                                            const showEllipsis = prev && page - prev > 1;
                                            return (
                                                <span key={page} className="page-btn-group">
                                                    {showEllipsis && <span className="page-ellipsis">…</span>}
                                                    <button
                                                        type="button"
                                                        className={`page-num-btn ${safePage === page ? 'active' : ''}`}
                                                        onClick={() => setCurrentPage(page)}
                                                    >
                                                        {page}
                                                    </button>
                                                </span>
                                            );
                                        })}

                                    <button
                                        type="button"
                                        className="page-nav-btn"
                                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                        disabled={safePage >= totalPages}
                                    >
                                        <span>Next</span>
                                        <ChevronRight size={16} />
                                    </button>
                                </div>
                            </div>
                        </>
                    )}
                </section>
            </div>

            {/* 5. LICENCE REVIEW & COMPLIANCE MODAL */}
            {selectedLicense && (
                <div className="lic-modal-backdrop" onClick={closeReviewModal} role="presentation">
                    <div
                        className="lic-review-modal"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="lic-modal-title"
                    >
                        {/* Modal Header */}
                        <div className="lic-modal-header">
                            <div className="modal-title-group">
                                <div className="modal-eyebrow-row">
                                    <span className="modal-id-pill">Licence #{selectedLicense.id}</span>
                                    <span className="modal-ver-pill">Version v{selectedLicense.version || 1}</span>
                                    <span className={`lic-status-badge status-${getStatusMeta(selectedLicense.verification_status).key}`}>
                                        {getStatusMeta(selectedLicense.verification_status).label}
                                    </span>
                                </div>
                                <h2 id="lic-modal-title">{selectedLicense.customer_name}</h2>
                                <p className="modal-customer-sub">{selectedLicense.customer_email}</p>
                            </div>

                            <button
                                type="button"
                                className="lic-modal-close"
                                onClick={closeReviewModal}
                                aria-label="Close review modal"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        {/* Modal Tabs */}
                        <div className="lic-modal-tabs" role="tablist">
                            <button
                                type="button"
                                role="tab"
                                aria-selected={activeTab === 'dossier'}
                                className={`modal-tab-btn ${activeTab === 'dossier' ? 'active' : ''}`}
                                onClick={() => handleTabSwitch('dossier')}
                            >
                                <IdCard size={15} />
                                <span>Dossier &amp; Documents</span>
                            </button>
                            <button
                                type="button"
                                role="tab"
                                aria-selected={activeTab === 'history'}
                                className={`modal-tab-btn ${activeTab === 'history' ? 'active' : ''}`}
                                onClick={() => handleTabSwitch('history')}
                            >
                                <History size={15} />
                                <span>Version History</span>
                            </button>
                            <button
                                type="button"
                                role="tab"
                                aria-selected={activeTab === 'audit'}
                                className={`modal-tab-btn ${activeTab === 'audit' ? 'active' : ''}`}
                                onClick={() => handleTabSwitch('audit')}
                            >
                                <ClipboardList size={15} />
                                <span>Verification Audit</span>
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="lic-modal-body">
                            {modalFeedback && (
                                <div className={`modal-feedback feedback-${modalFeedback.type}`} role="status">
                                    {modalFeedback.type === 'success' ? <CheckCircle2 size={17} /> : <AlertTriangle size={17} />}
                                    <span>{modalFeedback.message}</span>
                                </div>
                            )}

                            {/* TAB 1: DOSSIER & DOCUMENT PREVIEW */}
                            {activeTab === 'dossier' && (
                                <div className="modal-dossier-content">
                                    {/* Customer & Licence Metadata Grid */}
                                    <div className="dossier-details-card">
                                        <h3 className="dossier-section-heading">Licence &amp; Holder Specifications</h3>
                                        <div className="dossier-info-grid">
                                            <div className="dossier-field">
                                                <span>Full Licence Number</span>
                                                <strong className="mono-highlight">
                                                    {selectedLicense.full_license_number || selectedLicense.masked_license_number}
                                                </strong>
                                            </div>
                                            <div className="dossier-field">
                                                <span>Name on Licence</span>
                                                <strong>{selectedLicense.holder_name || selectedLicense.customer_name}</strong>
                                            </div>
                                            <div className="dossier-field">
                                                <span>Vehicle Class</span>
                                                <strong>{String(selectedLicense.vehicle_class || 'LMV').toUpperCase()}</strong>
                                            </div>
                                            <div className="dossier-field">
                                                <span>Date of Birth</span>
                                                <strong>{formatDate(selectedLicense.date_of_birth)}</strong>
                                            </div>
                                            <div className="dossier-field">
                                                <span>Issue Date</span>
                                                <strong>{formatDate(selectedLicense.issue_date)}</strong>
                                            </div>
                                            <div className="dossier-field">
                                                <span>Expiry Date</span>
                                                <strong className={getDaysUntilExpiry(selectedLicense.expiry_date) < 0 ? 'text-danger' : ''}>
                                                    {formatDate(selectedLicense.expiry_date)}
                                                </strong>
                                            </div>
                                            <div className="dossier-field">
                                                <span>Submitted / Updated</span>
                                                <strong>{formatDateTime(selectedLicense.updated_at || selectedLicense.created_at)}</strong>
                                            </div>
                                            <div className="dossier-field">
                                                <span>Reviewed By</span>
                                                <strong>
                                                    {selectedLicense.verified_by_name
                                                        ? `${selectedLicense.verified_by_name} (${formatDate(selectedLicense.verified_at)})`
                                                        : 'Not reviewed yet'}
                                                </strong>
                                            </div>
                                        </div>

                                        {selectedLicense.rejection_reason && (
                                            <div className="existing-rejection-box">
                                                <strong>Recorded Remarks / Rejection Reason:</strong>
                                                <p>{selectedLicense.rejection_reason}</p>
                                            </div>
                                        )}
                                    </div>

                                    {/* Inline Front & Back Document Previews */}
                                    <div className="dossier-docs-section">
                                        <h3 className="dossier-section-heading">Uploaded Driving Licence Documents</h3>
                                        <div className="doc-preview-grid">
                                            {(['front', 'back']).map((side) => {
                                                const hasSide = side === 'front' ? selectedLicense.has_front : selectedLicense.has_back;
                                                const state = docPreviews[side];
                                                const isPdf = state.type?.includes('pdf');

                                                return (
                                                    <div key={side} className="doc-preview-card">
                                                        <div className="doc-card-head">
                                                            <strong>{side === 'front' ? 'Front Side' : 'Back Side'}</strong>
                                                            {hasSide && (
                                                                <div className="doc-head-actions">
                                                                    {state.url && (
                                                                        <a
                                                                            href={state.url}
                                                                            target="_blank"
                                                                            rel="noopener noreferrer"
                                                                            className="doc-icon-link"
                                                                            title={`Open ${side} document in new tab`}
                                                                        >
                                                                            <ExternalLink size={14} />
                                                                        </a>
                                                                    )}
                                                                    <button
                                                                        type="button"
                                                                        className="doc-download-btn"
                                                                        onClick={() => handleDownloadDoc(selectedLicense.id, side, selectedLicense.customer_name)}
                                                                    >
                                                                        <Download size={13} />
                                                                        <span>Download</span>
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </div>

                                                        <div className="doc-preview-viewport">
                                                            {!hasSide ? (
                                                                <div className="doc-placeholder">
                                                                    <FileText size={28} />
                                                                    <span>No {side} document uploaded</span>
                                                                </div>
                                                            ) : state.loading ? (
                                                                <div className="doc-placeholder">
                                                                    <RefreshCw size={22} className="spin-icon" />
                                                                    <span>Loading secure preview...</span>
                                                                </div>
                                                            ) : state.error ? (
                                                                <div className="doc-placeholder error">
                                                                    <AlertTriangle size={24} />
                                                                    <span>{state.error}</span>
                                                                </div>
                                                            ) : state.url ? (
                                                                isPdf ? (
                                                                    <iframe
                                                                        src={state.url}
                                                                        title={`Driving licence ${side} PDF preview`}
                                                                        className="doc-pdf-frame"
                                                                    />
                                                                ) : (
                                                                    <img
                                                                        src={state.url}
                                                                        alt={`Driving licence ${side} side`}
                                                                        className="doc-img-preview"
                                                                    />
                                                                )
                                                            ) : null}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    {/* Compliance Review Actions */}
                                    <div className="dossier-decision-panel">
                                        <h3 className="dossier-section-heading">Verification Decision</h3>
                                        <div className="decision-columns">
                                            <div className="decision-box approve-box">
                                                <label htmlFor="approve-remarks-input">
                                                    Approval Remarks (Optional)
                                                </label>
                                                <input
                                                    id="approve-remarks-input"
                                                    type="text"
                                                    value={approvalRemarks}
                                                    onChange={(e) => setApprovalRemarks(e.target.value)}
                                                    placeholder="e.g. Clear copy verified, valid class & expiry"
                                                    disabled={actionLoading}
                                                />
                                                <button
                                                    type="button"
                                                    className="decision-approve-btn"
                                                    onClick={handleApprove}
                                                    disabled={actionLoading}
                                                >
                                                    <CheckCircle2 size={16} />
                                                    <span>{actionLoading ? 'Processing...' : 'Approve & Verify Licence'}</span>
                                                </button>
                                            </div>

                                            <div className="decision-box reject-box">
                                                <label htmlFor="reject-remarks-input">
                                                    Rejection Remarks (Required for rejection)
                                                </label>
                                                <textarea
                                                    id="reject-remarks-input"
                                                    rows={2}
                                                    value={rejectRemarks}
                                                    onChange={(e) => setRejectRemarks(e.target.value)}
                                                    placeholder="Explain why the submission is rejected (blurry photo, mismatch, expired)..."
                                                    disabled={actionLoading}
                                                />
                                                <button
                                                    type="button"
                                                    className="decision-reject-btn"
                                                    onClick={handleReject}
                                                    disabled={actionLoading}
                                                >
                                                    <XCircle size={16} />
                                                    <span>{actionLoading ? 'Processing...' : 'Reject with Remarks'}</span>
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* TAB 2: VERSION HISTORY */}
                            {activeTab === 'history' && (
                                <div className="modal-history-tab">
                                    {tabLoading ? (
                                        <div className="tab-loading-state">
                                            <RefreshCw size={20} className="spin-icon" />
                                            <span>Loading previous submissions...</span>
                                        </div>
                                    ) : historyList.length === 0 ? (
                                        <div className="tab-empty-state">
                                            <History size={28} />
                                            <p>No archived licence versions on record for this customer.</p>
                                        </div>
                                    ) : (
                                        <div className="history-cards-list">
                                            {historyList.map((ver) => {
                                                const stMeta = getStatusMeta(ver.verification_status);
                                                return (
                                                    <div key={ver.id} className="history-version-card">
                                                        <div className="hist-card-top">
                                                            <div className="hist-title-wrap">
                                                                <span className="hist-ver-badge">v{ver.version_number}</span>
                                                                <strong>{ver.license_number}</strong>
                                                                <span className="lic-class-badge">{ver.vehicle_class || 'LMV'}</span>
                                                            </div>
                                                            <span className={`lic-status-badge status-${stMeta.key}`}>
                                                                {stMeta.label}
                                                            </span>
                                                        </div>
                                                        <div className="hist-meta-row">
                                                            <span>Holder: <strong>{ver.holder_name || '—'}</strong></span>
                                                            <span>Expiry: <strong>{formatDate(ver.expiry_date)}</strong></span>
                                                            <span>Archived: <strong>{formatDateTime(ver.archived_at)}</strong></span>
                                                        </div>
                                                        {ver.rejection_reason && (
                                                            <p className="hist-remarks">Remarks: {ver.rejection_reason}</p>
                                                        )}
                                                        <div className="hist-doc-actions">
                                                            {ver.front_document_path && (
                                                                <button
                                                                    type="button"
                                                                    className="doc-download-btn"
                                                                    onClick={() => handleDownloadHistoryDoc(ver.id, ver.version_number, 'front')}
                                                                >
                                                                    <Download size={13} />
                                                                    <span>Download Front</span>
                                                                </button>
                                                            )}
                                                            {ver.back_document_path && (
                                                                <button
                                                                    type="button"
                                                                    className="doc-download-btn"
                                                                    onClick={() => handleDownloadHistoryDoc(ver.id, ver.version_number, 'back')}
                                                                >
                                                                    <Download size={13} />
                                                                    <span>Download Back</span>
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* TAB 3: AUDIT TRAIL */}
                            {activeTab === 'audit' && (
                                <div className="modal-audit-tab">
                                    {tabLoading ? (
                                        <div className="tab-loading-state">
                                            <RefreshCw size={20} className="spin-icon" />
                                            <span>Loading verification audit trail...</span>
                                        </div>
                                    ) : auditLogs.length === 0 ? (
                                        <div className="tab-empty-state">
                                            <ClipboardList size={28} />
                                            <p>No verification audit events logged yet for this licence.</p>
                                        </div>
                                    ) : (
                                        <ol className="audit-timeline">
                                            {auditLogs.map((log) => (
                                                <li key={log.id} className="audit-entry">
                                                    <div className="audit-dot" aria-hidden="true" />
                                                    <div className="audit-entry-card">
                                                        <div className="audit-entry-head">
                                                            <div className="audit-transition">
                                                                <span className="status-chip-muted">
                                                                    {log.previous_status || 'submitted'}
                                                                </span>
                                                                <span className="transition-arrow">→</span>
                                                                <span className={`lic-status-badge status-${getStatusMeta(log.new_status).key}`}>
                                                                    {log.new_status}
                                                                </span>
                                                            </div>
                                                            <time className="audit-time">{formatDateTime(log.created_at)}</time>
                                                        </div>
                                                        <div className="audit-actor">
                                                            Action by: <strong>{log.admin_name || 'System'}</strong>
                                                            {log.admin_email && <span> ({log.admin_email})</span>}
                                                        </div>
                                                        {log.remarks && (
                                                            <p className="audit-remarks">&ldquo;{log.remarks}&rdquo;</p>
                                                        )}
                                                    </div>
                                                </li>
                                            ))}
                                        </ol>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </main>
    );
}

export default AdminLicenses;
