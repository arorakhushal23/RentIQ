import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
    X, Camera, CheckCircle, AlertTriangle, Gauge, Fuel, Shield,
    Car, ArrowRight, Eye, Upload, FileCheck, RefreshCw, ImageOff,
    Maximize2, ChevronLeft, ChevronRight, Download
} from 'lucide-react';
import axiosInstance from '../../api/axiosInstance';
import { resolveBackendUrl, toAxiosRequestPath } from '../../utils/apiUrl';
import { useToast } from '../../context/ToastContext';
import Loader from '../common/Loader';
import './InspectionModal.css';

const PHOTO_CATEGORIES = [
    { value: 'front', label: 'Front View' },
    { value: 'rear', label: 'Rear View' },
    { value: 'left', label: 'Left Side' },
    { value: 'right', label: 'Right Side' },
    { value: 'interior', label: 'Interior Cabin' },
    { value: 'damage', label: 'Existing Damage / Scratches' },
    { value: 'dashboard', label: 'Dashboard & Cluster' },
    { value: 'tyres', label: 'Tyres & Wheels' },
    { value: 'other', label: 'Other' }
];

const PHOTO_CATEGORY_LABELS = PHOTO_CATEGORIES.reduce((acc, item) => {
    acc[item.value] = item.label;
    return acc;
}, {});

const getPhotoApiPath = (photoOrId) => {
    if (photoOrId && typeof photoOrId === 'object') {
        return photoOrId.photo_url || `/api/inspections/photo/${photoOrId.id}`;
    }
    return `/api/inspections/photo/${photoOrId}`;
};

export const getInspectionPhotoUrl = (photoOrId) => resolveBackendUrl(getPhotoApiPath(photoOrId));

function InspectionPhotoGallery({
    title,
    photos,
    photoStates,
    onRetryPhoto,
    onMarkPhotoError,
    onSelectPhoto,
    stageLabel
}) {
    if (!photos || photos.length === 0) return null;

    return (
        <div className="photos-gallery">
            <h5>{title} ({photos.length})</h5>
            <div className="photos-grid">
                {photos.map((photo, index) => {
                    const state = photoStates[photo.id] || { loading: true, url: '', error: null };
                    const categoryLabel =
                        PHOTO_CATEGORY_LABELS[photo.photo_category] || photo.photo_category || 'Photo';

                    return (
                        <div
                            key={photo.id}
                            className={`photo-thumb-card ${state.error ? 'has-error' : ''}`}
                            onClick={() => {
                                if (state.url && !state.error) {
                                    onSelectPhoto({ photos, index, stageLabel });
                                }
                            }}
                            role={state.url && !state.error ? 'button' : undefined}
                            tabIndex={state.url && !state.error ? 0 : undefined}
                            onKeyDown={(e) => {
                                if (state.url && !state.error && (e.key === 'Enter' || e.key === ' ')) {
                                    e.preventDefault();
                                    onSelectPhoto({ photos, index, stageLabel });
                                }
                            }}
                            title={state.url ? `Preview ${categoryLabel}` : categoryLabel}
                        >
                            {state.loading ? (
                                <div className="photo-state-placeholder" aria-label={`Loading ${categoryLabel}`}>
                                    <div className="photo-spinner" />
                                    <span>Loading...</span>
                                </div>
                            ) : state.error || !state.url ? (
                                <div className="photo-state-placeholder is-error">
                                    <ImageOff size={18} />
                                    <span>{state.error || 'Unavailable'}</span>
                                    <button
                                        type="button"
                                        className="photo-retry-btn"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onRetryPhoto(photo);
                                        }}
                                    >
                                        <RefreshCw size={11} /> Retry
                                    </button>
                                </div>
                            ) : (
                                <>
                                    <img
                                        src={state.url}
                                        alt={categoryLabel}
                                        loading="lazy"
                                        onError={() => onMarkPhotoError(photo.id)}
                                    />
                                    <span className="photo-zoom-hint" aria-hidden="true">
                                        <Maximize2 size={12} />
                                    </span>
                                </>
                            )}
                            <span className="cat-tag">{photo.photo_category}</span>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

function InspectionModal({ bookingId, isAdmin = false, onClose, onInspectionUpdated }) {
    const { showToast } = useToast();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [actionLoading, setActionLoading] = useState(false);

    // Active Tab in Modal: 'view_report' | 'record_pickup' | 'record_return'
    const [activeTab, setActiveTab] = useState('view_report');

    // Inspection Form State
    const [formType, setFormType] = useState('pickup');
    const [odometer, setOdometer] = useState('');
    const [fuelLevel, setFuelLevel] = useState(100);
    const [batteryPercentage, setBatteryPercentage] = useState('');
    const [exteriorCondition, setExteriorCondition] = useState('good');
    const [interiorCondition, setInteriorCondition] = useState('good');
    const [tyreCondition, setTyreCondition] = useState('good');
    const [headlightsCondition, setHeadlightsCondition] = useState('working');
    const [taillightsCondition, setTaillightsCondition] = useState('working');
    const [mirrorsCondition, setMirrorsCondition] = useState('intact');
    const [windowsCondition, setWindowsCondition] = useState('intact');
    const [brakesCondition, setBrakesCondition] = useState('optimal');
    const [existingScratches, setExistingScratches] = useState('');
    const [existingDents, setExistingDents] = useState('');
    const [damageDescription, setDamageDescription] = useState('');
    const [inspectionNotes, setInspectionNotes] = useState('');
    const [selectedPhotos, setSelectedPhotos] = useState([]);
    const [photoCategoryMap, setPhotoCategoryMap] = useState({});

    // Authenticated blob state + Lightbox preview
    const [photoStates, setPhotoStates] = useState({});
    const [lightboxState, setLightboxState] = useState(null);
    const blobUrlsRef = useRef({});
    const isMountedRef = useRef(true);

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
            Object.values(blobUrlsRef.current).forEach((url) => {
                if (url && url.startsWith('blob:')) {
                    URL.revokeObjectURL(url);
                }
            });
            blobUrlsRef.current = {};
        };
    }, []);

    const loadPhotoBlob = useCallback(async (photo) => {
        if (!photo?.id) return;

        setPhotoStates((prev) => ({
            ...prev,
            [photo.id]: { url: prev[photo.id]?.url || '', loading: true, error: null }
        }));

        try {
            const requestPath = toAxiosRequestPath(getPhotoApiPath(photo));
            const response = await axiosInstance.get(requestPath, {
                responseType: 'blob'
            });
            const blob = response.data;
            if (!blob || blob.size === 0 || (blob.type && !blob.type.startsWith('image/'))) {
                throw new Error('Invalid image response');
            }
            const nextUrl = URL.createObjectURL(blob);
            const prevUrl = blobUrlsRef.current[photo.id];
            blobUrlsRef.current[photo.id] = nextUrl;

            if (!isMountedRef.current) {
                URL.revokeObjectURL(nextUrl);
                return;
            }

            if (prevUrl && prevUrl !== nextUrl && prevUrl.startsWith('blob:')) {
                URL.revokeObjectURL(prevUrl);
            }

            setPhotoStates((prev) => ({
                ...prev,
                [photo.id]: { url: nextUrl, loading: false, error: null }
            }));
        } catch (err) {
            if (!isMountedRef.current) return;
            const status = err?.response?.status;
            let errorMessage = status === 404 ? 'File missing' : 'Failed to load';
            if (err?.response?.data instanceof Blob && err.response.data.type?.includes('json')) {
                try {
                    const parsed = JSON.parse(await err.response.data.text());
                    if (parsed?.message && !parsed.message.includes('Photograph file missing')) {
                        errorMessage = parsed.message;
                    }
                } catch {
                    // ignore malformed error payload
                }
            }
            setPhotoStates((prev) => ({
                ...prev,
                [photo.id]: {
                    url: '',
                    loading: false,
                    error: errorMessage
                }
            }));
        }
    }, []);

    const markPhotoDecodeError = useCallback((photoId) => {
        setPhotoStates((prev) => ({
            ...prev,
            [photoId]: {
                ...(prev[photoId] || {}),
                loading: false,
                error: 'Invalid image'
            }
        }));
    }, []);

    const fetchInspections = async () => {
        setLoading(true);
        setError('');
        try {
            const res = await axiosInstance.get(`/inspections/booking/${bookingId}`);
            setData(res.data);
            if (!res.data.pickupInspection && isAdmin) {
                setActiveTab('record_pickup');
                setFormType('pickup');
            } else {
                setActiveTab('view_report');
            }
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to load vehicle inspections.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (bookingId) {
            fetchInspections();
        }
    }, [bookingId]);

    useEffect(() => {
        const pickupPhotos = data?.pickupInspection?.photos || [];
        const returnPhotos = data?.returnInspection?.photos || [];
        const allPhotos = [...pickupPhotos, ...returnPhotos];
        allPhotos.forEach((photo) => {
            loadPhotoBlob(photo);
        });
    }, [data, loadPhotoBlob]);

    useEffect(() => {
        if (!lightboxState) return undefined;
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                setLightboxState(null);
            } else if (e.key === 'ArrowLeft' && lightboxState.photos.length > 1) {
                setLightboxState((prev) => prev && {
                    ...prev,
                    index: (prev.index - 1 + prev.photos.length) % prev.photos.length
                });
            } else if (e.key === 'ArrowRight' && lightboxState.photos.length > 1) {
                setLightboxState((prev) => prev && {
                    ...prev,
                    index: (prev.index + 1) % prev.photos.length
                });
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [lightboxState]);

    // Handle Photo File Select
    const handleFileChange = (e) => {
        const files = Array.from(e.target.files);
        setSelectedPhotos(files);
        const map = {};
        files.forEach((f, idx) => {
            map[idx] = PHOTO_CATEGORIES[idx % PHOTO_CATEGORIES.length].value;
        });
        setPhotoCategoryMap(map);
    };

    // Submit Inspection (Admin)
    const handleSubmitInspection = async (e) => {
        e.preventDefault();
        if (!odometer) {
            showToast('Please enter a valid odometer reading.', 'warning');
            return;
        }

        setActionLoading(true);
        setError('');
        try {
            const formData = new FormData();
            formData.append('booking_id', bookingId);
            formData.append('inspection_type', formType);
            formData.append('odometer_reading', odometer);
            formData.append('fuel_level', fuelLevel);
            if (batteryPercentage) formData.append('battery_percentage', batteryPercentage);
            formData.append('exterior_condition', exteriorCondition);
            formData.append('interior_condition', interiorCondition);
            formData.append('tyre_condition', tyreCondition);
            formData.append('headlights_condition', headlightsCondition);
            formData.append('taillights_condition', taillightsCondition);
            formData.append('mirrors_condition', mirrorsCondition);
            formData.append('windows_condition', windowsCondition);
            formData.append('brakes_condition', brakesCondition);
            formData.append('existing_scratches', existingScratches);
            formData.append('existing_dents', existingDents);
            formData.append('damage_description', damageDescription);
            formData.append('inspection_notes', inspectionNotes);

            selectedPhotos.forEach((file, idx) => {
                formData.append('photos', file);
                formData.append('photo_categories', photoCategoryMap[idx] || 'other');
            });

            await axiosInstance.post('/admin/inspections', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });

            showToast(
                formType === 'pickup'
                    ? 'Pickup inspection recorded successfully.'
                    : 'Return inspection recorded successfully.',
                'success'
            );
            setSelectedPhotos([]);
            await fetchInspections();
            setActiveTab('view_report');
            if (onInspectionUpdated) onInspectionUpdated();
        } catch (err) {
            const msg = err.response?.data?.message || 'Failed to submit inspection.';
            setError(msg);
            showToast(msg, 'error');
        } finally {
            setActionLoading(false);
        }
    };

    // Customer accepts vehicle condition
    const handleCustomerAccept = async (inspId) => {
        setActionLoading(true);
        try {
            await axiosInstance.post(`/inspections/${inspId}/accept`);
            showToast('Vehicle condition accepted successfully.', 'success');
            await fetchInspections();
            if (onInspectionUpdated) onInspectionUpdated();
        } catch (err) {
            showToast(err.response?.data?.message || 'Failed to accept vehicle condition.', 'error');
        } finally {
            setActionLoading(false);
        }
    };

    // Admin Handover
    const handleCompleteHandover = async () => {
        setActionLoading(true);
        try {
            await axiosInstance.post(`/admin/inspections/booking/${bookingId}/handover`);
            showToast('Vehicle handover complete! Booking is now Active.', 'success');
            await fetchInspections();
            if (onInspectionUpdated) onInspectionUpdated();
        } catch (err) {
            showToast(err.response?.data?.message || 'Failed to complete handover.', 'error');
        } finally {
            setActionLoading(false);
        }
    };

    // Admin Complete Rental
    const handleCompleteRental = async () => {
        setActionLoading(true);
        try {
            await axiosInstance.post(`/admin/inspections/booking/${bookingId}/complete-rental`);
            showToast('Rental successfully completed and closed.', 'success');
            await fetchInspections();
            if (onInspectionUpdated) onInspectionUpdated();
        } catch (err) {
            showToast(err.response?.data?.message || 'Failed to complete rental.', 'error');
        } finally {
            setActionLoading(false);
        }
    };

    const booking = data?.booking || {};
    const pickup = data?.pickupInspection || null;
    const ret = data?.returnInspection || null;
    const diff = data?.differenceReport || null;

    return (
        <div className="modal-backdrop-inspection" onClick={onClose}>
            <div className="inspection-modal-window" onClick={(e) => e.stopPropagation()}>
                <header className="inspection-modal-header">
                    <div className="header-title-block">
                        <Car size={22} className="header-icon" />
                        <div>
                            <h3>Digital Vehicle Inspection System</h3>
                            <span className="booking-ref-sub">
                                Booking #{bookingId} • {booking.vehicle_name || 'Vehicle'} ({booking.registration_number || 'Fleet'})
                            </span>
                        </div>
                    </div>
                    <button type="button" className="close-btn" onClick={onClose} aria-label="Close modal">
                        <X size={20} />
                    </button>
                </header>

                {/* Sub-nav / Stage tabs */}
                <div className="inspection-tabs-bar">
                    <button
                        type="button"
                        className={`sub-tab-btn ${activeTab === 'view_report' ? 'active' : ''}`}
                        onClick={() => setActiveTab('view_report')}
                    >
                        <FileCheck size={16} />
                        <span>Inspection Report & Differences</span>
                    </button>

                    {isAdmin && !pickup && (
                        <button
                            type="button"
                            className={`sub-tab-btn ${activeTab === 'record_pickup' ? 'active' : ''}`}
                            onClick={() => {
                                setFormType('pickup');
                                setActiveTab('record_pickup');
                            }}
                        >
                            <Camera size={16} />
                            <span>Record Pickup Inspection</span>
                        </button>
                    )}

                    {isAdmin && pickup && !ret && (
                        <button
                            type="button"
                            className={`sub-tab-btn ${activeTab === 'record_return' ? 'active' : ''}`}
                            onClick={() => {
                                setFormType('return');
                                setOdometer(pickup.odometer_reading ? String(pickup.odometer_reading) : '');
                                setActiveTab('record_return');
                            }}
                        >
                            <Camera size={16} />
                            <span>Record Return Inspection</span>
                        </button>
                    )}
                </div>

                <div className="inspection-modal-body">
                    {loading ? (
                        <div className="inspection-loading-wrap">
                            <Loader message="Loading vehicle inspection dossier..." />
                        </div>
                    ) : error ? (
                        <div className="inspection-error-banner" role="alert">
                            <AlertTriangle size={18} />
                            <span>{error}</span>
                        </div>
                    ) : (
                        <>
                            {/* TAB: VIEW REPORT */}
                            {activeTab === 'view_report' && (
                                <div className="inspection-report-view">
                                    {/* Action Bar for Handover / Return Status */}
                                    <div className="inspection-status-workflow-bar">
                                        <div className="workflow-step-pill">
                                            <span className={`step-circle ${pickup ? 'completed' : 'pending'}`}>
                                                {pickup ? '✓' : '1'}
                                            </span>
                                            <div>
                                                <strong>Before Rental Inspection</strong>
                                                <small>{pickup ? 'Completed by Admin' : 'Pending Admin'}</small>
                                            </div>
                                        </div>

                                        <ArrowRight size={18} className="step-arrow" />

                                        <div className="workflow-step-pill">
                                            <span className={`step-circle ${pickup?.customer_accepted ? 'completed' : 'pending'}`}>
                                                {pickup?.customer_accepted ? '✓' : '2'}
                                            </span>
                                            <div>
                                                <strong>Customer Review & Acceptance</strong>
                                                <small>{pickup?.customer_accepted ? 'Accepted by Renter' : 'Awaiting Customer'}</small>
                                            </div>
                                        </div>

                                        <ArrowRight size={18} className="step-arrow" />

                                        <div className="workflow-step-pill">
                                            <span className={`step-circle ${ret ? 'completed' : 'pending'}`}>
                                                {ret ? '✓' : '3'}
                                            </span>
                                            <div>
                                                <strong>After Rental Inspection</strong>
                                                <small>{ret ? 'Completed by Admin' : 'Pending Return'}</small>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Customer Acceptance Callout */}
                                    {pickup && !pickup.customer_accepted && !isAdmin && (
                                        <div className="customer-action-card">
                                            <div className="action-text">
                                                <h4>Review Vehicle Condition Before Handover</h4>
                                                <p>
                                                    Please review the recorded odometer reading, fuel level, and vehicle photographs below. By clicking accept, you acknowledge the current vehicle condition.
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                className="accept-condition-btn"
                                                onClick={() => handleCustomerAccept(pickup.id)}
                                                disabled={actionLoading}
                                            >
                                                <CheckCircle size={18} />
                                                <span>{actionLoading ? 'Confirming...' : 'I Accept Vehicle Condition'}</span>
                                            </button>
                                        </div>
                                    )}

                                    {/* Admin Awaiting Customer Acceptance notice */}
                                    {Boolean(isAdmin && pickup && !pickup.customer_accepted && booking.status === 'confirmed') && (
                                        <div className="admin-handover-pending-card" style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '12px',
                                            padding: '14px 18px',
                                            background: 'rgba(234, 179, 8, 0.1)',
                                            border: '1px solid rgba(234, 179, 8, 0.3)',
                                            borderRadius: '10px',
                                            color: 'var(--warning-color, #eab308)',
                                            marginBottom: '20px'
                                        }}>
                                            <AlertTriangle size={20} />
                                            <div>
                                                <strong style={{ display: 'block', fontSize: '14px', marginBottom: '2px' }}>
                                                    Pickup Inspection Recorded — Awaiting Customer Acceptance
                                                </strong>
                                                <small style={{ color: 'var(--text-muted)' }}>
                                                    The customer has been notified to review the vehicle condition. Once accepted, the Handover button will unlock here.
                                                </small>
                                            </div>
                                        </div>
                                    )}

                                    {/* Admin Handover Trigger */}
                                    {Boolean(isAdmin && pickup && pickup.customer_accepted && booking.status === 'confirmed') && (
                                        <div className="admin-handover-card">
                                            <div>
                                                <h4>Ready for Vehicle Handover</h4>
                                                <p>Customer has verified and accepted the vehicle condition. You can now handover the keys.</p>
                                            </div>
                                            <button
                                                type="button"
                                                className="handover-btn"
                                                onClick={handleCompleteHandover}
                                                disabled={actionLoading}
                                            >
                                                <Shield size={18} />
                                                <span>Complete Handover (Set Active)</span>
                                            </button>
                                        </div>
                                    )}

                                    {/* Admin Complete Rental Trigger */}
                                    {isAdmin && ret && booking.status === 'active' && (
                                        <div className="admin-complete-card">
                                            <div>
                                                <h4>Return Inspection Complete</h4>
                                                <p>Differences calculated. Proceed to settle and complete rental reservation.</p>
                                            </div>
                                            <button
                                                type="button"
                                                className="complete-rental-btn"
                                                onClick={handleCompleteRental}
                                                disabled={actionLoading}
                                            >
                                                <CheckCircle size={18} />
                                                <span>Complete & Close Rental</span>
                                            </button>
                                        </div>
                                    )}

                                    {/* Differences Analysis Card (When Both Completed) */}
                                    {diff && (
                                        <div className="difference-analysis-card">
                                            <h4 className="card-title">Automatic Rental Difference Analysis</h4>
                                            <div className="diff-kpi-grid">
                                                <div className="diff-kpi-item">
                                                    <span className="diff-kpi-label">Distance Travelled</span>
                                                    <strong className="diff-kpi-val">{diff.distanceTravelledKm} km</strong>
                                                    <small>Starting: {diff.startingOdometer} km → Final: {diff.finalOdometer} km</small>
                                                </div>

                                                <div className="diff-kpi-item">
                                                    <span className="diff-kpi-label">Fuel Level Comparison</span>
                                                    <strong className={`diff-kpi-val ${diff.isFuelDeficit ? 'deficit' : 'balanced'}`}>
                                                        {diff.fuelDifferencePercentage > 0 ? `+${diff.fuelDifferencePercentage}%` : `${diff.fuelDifferencePercentage}%`}
                                                    </strong>
                                                    <small>Starting: {diff.startingFuelLevel}% → Final: {diff.finalFuelLevel}%</small>
                                                </div>

                                                <div className="diff-kpi-item">
                                                    <span className="diff-kpi-label">Damage Assessment</span>
                                                    <strong className={`diff-kpi-val ${diff.newDamageReported ? 'damage-alert' : 'clean'}`}>
                                                        {diff.newDamageReported ? 'New Remarks' : 'Clean Return'}
                                                    </strong>
                                                    <small>{diff.damageRemarks}</small>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {/* Inspections Side-by-Side Grid */}
                                    <div className="inspections-side-by-side">
                                        {/* Pickup Inspection Box */}
                                        <div className="inspection-stage-card">
                                            <div className="card-stage-header pickup-head">
                                                <h4>Before Rental (Pickup)</h4>
                                                {pickup ? (
                                                    <span className="status-pill verified">Completed</span>
                                                ) : (
                                                    <span className="status-pill pending">Pending</span>
                                                )}
                                            </div>

                                            {pickup ? (
                                                <div className="stage-content">
                                                    <div className="metrics-row">
                                                        <div className="metric-box">
                                                            <Gauge size={16} />
                                                            <span>Odometer</span>
                                                            <strong>{pickup.odometer_reading} km</strong>
                                                        </div>
                                                        <div className="metric-box">
                                                            <Fuel size={16} />
                                                            <span>Fuel</span>
                                                            <strong>{pickup.fuel_level}%</strong>
                                                        </div>
                                                        <div className="metric-box">
                                                            <Car size={16} />
                                                            <span>Exterior</span>
                                                            <strong>{pickup.exterior_condition}</strong>
                                                        </div>
                                                    </div>

                                                    <div className="checklist-summary">
                                                        <div className="check-item"><span>Interior:</span> <b>{pickup.interior_condition}</b></div>
                                                        <div className="check-item"><span>Tyres:</span> <b>{pickup.tyre_condition}</b></div>
                                                        <div className="check-item"><span>Headlights:</span> <b>{pickup.headlights_condition}</b></div>
                                                        <div className="check-item"><span>Taillights:</span> <b>{pickup.taillights_condition}</b></div>
                                                        <div className="check-item"><span>Mirrors:</span> <b>{pickup.mirrors_condition || 'intact'}</b></div>
                                                        <div className="check-item"><span>Windows:</span> <b>{pickup.windows_condition || 'intact'}</b></div>
                                                        <div className="check-item"><span>Brakes:</span> <b>{pickup.brakes_condition}</b></div>
                                                    </div>

                                                    {pickup.existing_scratches && (
                                                        <div className="notes-block">
                                                            <small>Existing Scratches / Dents:</small>
                                                            <p>{pickup.existing_scratches}</p>
                                                        </div>
                                                    )}

                                                    <InspectionPhotoGallery
                                                        title="Photographs"
                                                        photos={pickup.photos}
                                                        photoStates={photoStates}
                                                        onRetryPhoto={loadPhotoBlob}
                                                        onMarkPhotoError={markPhotoDecodeError}
                                                        onSelectPhoto={setLightboxState}
                                                        stageLabel="Pickup"
                                                    />
                                                </div>
                                            ) : (
                                                <p className="no-stage-text">Before rental inspection has not been recorded yet.</p>
                                            )}
                                        </div>

                                        {/* Return Inspection Box */}
                                        <div className="inspection-stage-card">
                                            <div className="card-stage-header return-head">
                                                <h4>After Rental (Return)</h4>
                                                {ret ? (
                                                    <span className="status-pill verified">Completed</span>
                                                ) : (
                                                    <span className="status-pill pending">Pending</span>
                                                )}
                                            </div>

                                            {ret ? (
                                                <div className="stage-content">
                                                    <div className="metrics-row">
                                                        <div className="metric-box">
                                                            <Gauge size={16} />
                                                            <span>Final Odometer</span>
                                                            <strong>{ret.odometer_reading} km</strong>
                                                        </div>
                                                        <div className="metric-box">
                                                            <Fuel size={16} />
                                                            <span>Final Fuel</span>
                                                            <strong>{ret.fuel_level}%</strong>
                                                        </div>
                                                        <div className="metric-box">
                                                            <Car size={16} />
                                                            <span>Exterior</span>
                                                            <strong>{ret.exterior_condition}</strong>
                                                        </div>
                                                    </div>

                                                    <div className="checklist-summary">
                                                        <div className="check-item"><span>Interior:</span> <b>{ret.interior_condition}</b></div>
                                                        <div className="check-item"><span>Tyres:</span> <b>{ret.tyre_condition}</b></div>
                                                        <div className="check-item"><span>Headlights:</span> <b>{ret.headlights_condition}</b></div>
                                                        <div className="check-item"><span>Taillights:</span> <b>{ret.taillights_condition}</b></div>
                                                        <div className="check-item"><span>Mirrors:</span> <b>{ret.mirrors_condition || 'intact'}</b></div>
                                                        <div className="check-item"><span>Windows:</span> <b>{ret.windows_condition || 'intact'}</b></div>
                                                        <div className="check-item"><span>Brakes:</span> <b>{ret.brakes_condition}</b></div>
                                                    </div>

                                                    {ret.damage_description && (
                                                        <div className="notes-block damage-highlight">
                                                            <small>New Damage / Remarks:</small>
                                                            <p>{ret.damage_description}</p>
                                                        </div>
                                                    )}

                                                    <InspectionPhotoGallery
                                                        title="Return Photographs"
                                                        photos={ret.photos}
                                                        photoStates={photoStates}
                                                        onRetryPhoto={loadPhotoBlob}
                                                        onMarkPhotoError={markPhotoDecodeError}
                                                        onSelectPhoto={setLightboxState}
                                                        stageLabel="Return"
                                                    />
                                                </div>
                                            ) : (
                                                <p className="no-stage-text">After rental return inspection will be completed when customer returns vehicle.</p>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* TAB: RECORD INSPECTION FORM (ADMIN ONLY) */}
                            {(activeTab === 'record_pickup' || activeTab === 'record_return') && (
                                <form onSubmit={handleSubmitInspection} className="inspection-record-form">
                                    <h4 className="form-legend">
                                        Record {formType === 'pickup' ? 'Before Rental (Pickup)' : 'After Rental (Return)'} Inspection
                                    </h4>

                                    <div className="form-grid-3col">
                                        <div className="form-group">
                                            <label>Odometer Reading (km) *</label>
                                            <input
                                                type="number"
                                                min="0"
                                                placeholder="e.g. 25000"
                                                value={odometer}
                                                onChange={(e) => setOdometer(e.target.value)}
                                                required
                                            />
                                        </div>

                                        <div className="form-group">
                                            <label>Fuel Level (0-100%) *</label>
                                            <div className="range-wrap">
                                                <input
                                                    type="range"
                                                    min="0"
                                                    max="100"
                                                    value={fuelLevel}
                                                    onChange={(e) => setFuelLevel(Number(e.target.value))}
                                                />
                                                <span className="range-val">{fuelLevel}%</span>
                                            </div>
                                        </div>

                                        <div className="form-group">
                                            <label>Battery % (if EV)</label>
                                            <input
                                                type="number"
                                                min="0"
                                                max="100"
                                                placeholder="Optional for EV"
                                                value={batteryPercentage}
                                                onChange={(e) => setBatteryPercentage(e.target.value)}
                                            />
                                        </div>
                                    </div>

                                    {/* Checklist */}
                                    <h5 className="sub-legend">Condition Checklist</h5>
                                    <div className="form-grid-4col">
                                        <div className="form-group">
                                            <label>Exterior Condition</label>
                                            <select value={exteriorCondition} onChange={(e) => setExteriorCondition(e.target.value)}>
                                                <option value="excellent">Excellent</option>
                                                <option value="good">Good</option>
                                                <option value="fair">Fair</option>
                                                <option value="poor">Poor</option>
                                                <option value="damaged">Damaged</option>
                                            </select>
                                        </div>

                                        <div className="form-group">
                                            <label>Interior Cabin</label>
                                            <select value={interiorCondition} onChange={(e) => setInteriorCondition(e.target.value)}>
                                                <option value="excellent">Excellent (Clean)</option>
                                                <option value="good">Good</option>
                                                <option value="fair">Fair</option>
                                                <option value="poor">Poor (Dirty)</option>
                                            </select>
                                        </div>

                                        <div className="form-group">
                                            <label>Tyres & Wheels</label>
                                            <select value={tyreCondition} onChange={(e) => setTyreCondition(e.target.value)}>
                                                <option value="excellent">Excellent</option>
                                                <option value="good">Good</option>
                                                <option value="fair">Fair</option>
                                                <option value="worn">Worn</option>
                                            </select>
                                        </div>

                                        <div className="form-group">
                                            <label>Braking System</label>
                                            <select value={brakesCondition} onChange={(e) => setBrakesCondition(e.target.value)}>
                                                <option value="optimal">Optimal</option>
                                                <option value="satisfactory">Satisfactory</option>
                                                <option value="needs_attention">Needs Attention</option>
                                            </select>
                                        </div>

                                        <div className="form-group">
                                            <label>Headlights & Foglamps</label>
                                            <select value={headlightsCondition} onChange={(e) => setHeadlightsCondition(e.target.value)}>
                                                <option value="working">Working (Optimal)</option>
                                                <option value="faulty">Faulty</option>
                                                <option value="damaged">Damaged / Broken</option>
                                            </select>
                                        </div>

                                        <div className="form-group">
                                            <label>Taillights & Indicators</label>
                                            <select value={taillightsCondition} onChange={(e) => setTaillightsCondition(e.target.value)}>
                                                <option value="working">Working (Optimal)</option>
                                                <option value="faulty">Faulty</option>
                                                <option value="damaged">Damaged / Broken</option>
                                            </select>
                                        </div>

                                        <div className="form-group">
                                            <label>Side Mirrors & Rearview</label>
                                            <select value={mirrorsCondition} onChange={(e) => setMirrorsCondition(e.target.value)}>
                                                <option value="intact">Intact & Clean</option>
                                                <option value="cracked">Cracked</option>
                                                <option value="missing">Missing / Loose</option>
                                            </select>
                                        </div>

                                        <div className="form-group">
                                            <label>Windows & Windshield</label>
                                            <select value={windowsCondition} onChange={(e) => setWindowsCondition(e.target.value)}>
                                                <option value="intact">Intact & Clear</option>
                                                <option value="cracked">Cracked / Chipped</option>
                                                <option value="scratched">Scratched</option>
                                            </select>
                                        </div>
                                    </div>

                                    {/* Damage Notes */}
                                    <div className="form-grid-2col">
                                        <div className="form-group">
                                            <label>Existing Scratches / Dents</label>
                                            <textarea
                                                rows="2"
                                                placeholder="Describe any scratch locations or minor paint imperfections..."
                                                value={existingScratches}
                                                onChange={(e) => setExistingScratches(e.target.value)}
                                            />
                                        </div>

                                        <div className="form-group">
                                            <label>Additional Damage Notes</label>
                                            <textarea
                                                rows="2"
                                                placeholder="Document any accessories or remarks..."
                                                value={damageDescription}
                                                onChange={(e) => setDamageDescription(e.target.value)}
                                            />
                                        </div>
                                    </div>

                                    {/* Photo Upload Section */}
                                    <h5 className="sub-legend">Upload Inspection Photographs</h5>
                                    <div className="file-upload-dropzone">
                                        <Camera size={26} className="upload-icon" />
                                        <p>Select multiple photographs (Front, Rear, Left, Right, Dashboard, Tyres, Damage)</p>
                                        <input
                                            type="file"
                                            multiple
                                            accept="image/*"
                                            onChange={handleFileChange}
                                        />
                                    </div>

                                    {selectedPhotos.length > 0 && (
                                        <div className="selected-photos-assignment">
                                            <h6>Assign Photo Categories ({selectedPhotos.length} selected):</h6>
                                            <div className="photo-assign-grid">
                                                {selectedPhotos.map((f, idx) => (
                                                    <div key={idx} className="assign-row">
                                                        <span className="file-name">{f.name}</span>
                                                        <select
                                                            value={photoCategoryMap[idx] || 'other'}
                                                            onChange={(e) => setPhotoCategoryMap({ ...photoCategoryMap, [idx]: e.target.value })}
                                                        >
                                                            {PHOTO_CATEGORIES.map(c => (
                                                                <option key={c.value} value={c.value}>{c.label}</option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    <div className="form-actions-right">
                                        <button
                                            type="button"
                                            className="cancel-form-btn"
                                            onClick={() => setActiveTab('view_report')}
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="submit"
                                            className="submit-insp-btn"
                                            disabled={actionLoading}
                                        >
                                            <Upload size={16} />
                                            <span>{actionLoading ? 'Saving Inspection...' : `Save ${formType} Inspection`}</span>
                                        </button>
                                    </div>
                                </form>
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* Lightbox Modal */}
            {lightboxState && (() => {
                const activePhoto = lightboxState.photos?.[lightboxState.index];
                const activeState = activePhoto ? photoStates[activePhoto.id] : null;
                if (!activePhoto || !activeState?.url) return null;

                const categoryLabel =
                    PHOTO_CATEGORY_LABELS[activePhoto.photo_category] ||
                    activePhoto.photo_category ||
                    'Inspection Photo';
                const hasMultiple = lightboxState.photos.length > 1;

                const handleDownload = () => {
                    const a = document.createElement('a');
                    a.href = activeState.url;
                    a.download = `inspection_${activePhoto.id}_${activePhoto.photo_category || 'photo'}.jpg`;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                };

                return (
                    <div className="photo-lightbox-backdrop" onClick={() => setLightboxState(null)}>
                        <div className="lightbox-dialog" onClick={(e) => e.stopPropagation()}>
                            <div className="lightbox-toolbar">
                                <div className="lightbox-meta">
                                    <span className="lightbox-stage-pill">{lightboxState.stageLabel}</span>
                                    <span className="lightbox-title">{categoryLabel}</span>
                                    <span className="lightbox-counter">
                                        {lightboxState.index + 1} / {lightboxState.photos.length}
                                    </span>
                                </div>
                                <div className="lightbox-actions">
                                    <button
                                        type="button"
                                        className="lightbox-action-btn"
                                        onClick={handleDownload}
                                        title="Download photograph"
                                    >
                                        <Download size={14} /> Download
                                    </button>
                                    <button
                                        type="button"
                                        className="close-lightbox"
                                        onClick={() => setLightboxState(null)}
                                        aria-label="Close photo preview"
                                    >
                                        <X size={18} />
                                    </button>
                                </div>
                            </div>

                            <div className="lightbox-stage">
                                {hasMultiple && (
                                    <button
                                        type="button"
                                        className="lightbox-nav-btn prev"
                                        onClick={() => setLightboxState((prev) => prev && {
                                            ...prev,
                                            index: (prev.index - 1 + prev.photos.length) % prev.photos.length
                                        })}
                                        aria-label="Previous photo"
                                    >
                                        <ChevronLeft size={20} />
                                    </button>
                                )}

                                <img src={activeState.url} alt={`${lightboxState.stageLabel} - ${categoryLabel}`} />

                                {hasMultiple && (
                                    <button
                                        type="button"
                                        className="lightbox-nav-btn next"
                                        onClick={() => setLightboxState((prev) => prev && {
                                            ...prev,
                                            index: (prev.index + 1) % prev.photos.length
                                        })}
                                        aria-label="Next photo"
                                    >
                                        <ChevronRight size={20} />
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                );
            })()}
        </div>
    );
}

export default InspectionModal;

