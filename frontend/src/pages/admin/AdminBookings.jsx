import { useEffect, useState } from 'react';
import { FileText, Camera, AlertTriangle, RefreshCw, X } from 'lucide-react';
import axiosInstance from '../../api/axiosInstance';
import { useToast } from '../../context/ToastContext';
import AgreementModal from '../../components/agreement/AgreementModal';
import InspectionModal from '../../components/inspection/InspectionModal';
import './AdminBookings.css';
import {
    formatDisplayDateTime,
    calculateRentalDuration
} from '../../utils/bookingUtils';

const STATUSES = [
    'all',
    'pending',
    'confirmed',
    'active',
    'completed',
    'cancelled',
];

function formatDate(date) {
    if (!date) return '—';
    return formatDisplayDateTime(date);
}

function formatCurrency(amount) {
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 2,
    }).format(Number(amount) || 0);
}

function getStatusActions(status) {
    if (status === 'pending') {
        return ['confirmed', 'cancelled'];
    }

    if (status === 'confirmed') {
        return ['active', 'completed', 'cancelled'];
    }

    if (status === 'active') {
        return ['completed', 'cancelled'];
    }

    return [];
}

function getStatusDescription(targetStatus) {
    switch (targetStatus) {
        case 'confirmed':
            return 'Confirms the reservation slot and notifies the customer to proceed with rental agreement & pickup.';
        case 'active':
            return 'Marks the vehicle as actively handed over to the customer on an ongoing trip.';
        case 'completed':
            return 'This action is final and cannot be reversed. Closes the rental and releases the vehicle for future bookings.';
        case 'cancelled':
            return 'This action is permanent and cannot be undone. Cancels the reservation and frees the vehicle slot.';
        default:
            return '';
    }
}

function AdminBookings() {
    const { showToast } = useToast();
    const [bookings, setBookings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    const [selectedBooking, setSelectedBooking] = useState(null);
    const [detailsLoading, setDetailsLoading] = useState(false);
    const [detailsError, setDetailsError] = useState('');

    const [updatingBookingId, setUpdatingBookingId] = useState(null);
    const [statusModalBooking, setStatusModalBooking] = useState(null);
    const [nextStatusValue, setNextStatusValue] = useState('');
    const [confirmImportantChange, setConfirmImportantChange] = useState(false);
    const [statusModalError, setStatusModalError] = useState('');

    const [agreementModalBookingId, setAgreementModalBookingId] = useState(null);
    const [inspectionModalBookingId, setInspectionModalBookingId] = useState(null);

    useEffect(() => {
        const timeoutId = setTimeout(() => {
            fetchBookings();
        }, 300);

        return () => clearTimeout(timeoutId);
        // Search and filter changes intentionally trigger a debounced request.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search, statusFilter]);

    async function fetchBookings() {
        setLoading(true);
        setError('');

        try {
            const params = {};

            if (statusFilter !== 'all') {
                params.status = statusFilter;
            }

            if (search.trim()) {
                params.search = search.trim();
            }

            const response = await axiosInstance.get('/admin/bookings', {
                params,
            });

            setBookings(
                Array.isArray(response.data) ? response.data : []
            );
        } catch (err) {
            console.error('Error fetching bookings:', err);

            setError(
                err.response?.data?.message ||
                'Unable to load bookings. Please try again.'
            );
        } finally {
            setLoading(false);
        }
    }

    async function viewBookingDetails(bookingId) {
        setSelectedBooking(null);
        setDetailsError('');
        setDetailsLoading(true);

        try {
            const response = await axiosInstance.get(
                `/admin/bookings/${bookingId}`
            );

            setSelectedBooking(response.data);
        } catch (err) {
            console.error('Error fetching booking details:', err);

            setDetailsError(
                err.response?.data?.message ||
                'Unable to load booking details.'
            );
        } finally {
            setDetailsLoading(false);
        }
    }

    function openStatusModal(booking) {
        setStatusModalBooking(booking);
        setNextStatusValue('');
        setConfirmImportantChange(false);
        setStatusModalError('');
    }

    function closeStatusModal() {
        if (updatingBookingId) return;
        setStatusModalBooking(null);
        setNextStatusValue('');
        setConfirmImportantChange(false);
        setStatusModalError('');
    }

    async function handleConfirmStatusUpdate(event) {
        event.preventDefault();
        if (!statusModalBooking) return;

        const bookingId = statusModalBooking.booking_id;
        const normalizedStatus = String(nextStatusValue || '').trim().toLowerCase();
        const allowedStatuses = getStatusActions(statusModalBooking.status);

        if (!normalizedStatus || normalizedStatus === statusModalBooking.status) {
            setStatusModalError('Please choose a different status for this booking.');
            return;
        }

        if (!allowedStatuses.includes(normalizedStatus)) {
            setStatusModalError(
                `Invalid status transition. Allowed options: ${allowedStatuses.join(', ') || 'none'}`
            );
            return;
        }

        const isImportant = normalizedStatus === 'cancelled' || normalizedStatus === 'completed';
        if (isImportant && !confirmImportantChange) {
            setStatusModalError(`Please confirm updating booking #${bookingId} to "${normalizedStatus}".`);
            return;
        }

        setUpdatingBookingId(bookingId);
        setStatusModalError('');

        try {
            await axiosInstance.patch(
                `/admin/bookings/${bookingId}/status`,
                { status: normalizedStatus }
            );

            showToast(
                `Booking #${bookingId} status updated to ${normalizedStatus}.`,
                'success'
            );

            setStatusModalBooking(null);
            setNextStatusValue('');
            setConfirmImportantChange(false);

            if (selectedBooking?.booking_id === bookingId) {
                await viewBookingDetails(bookingId);
            }

            await fetchBookings();
        } catch (err) {
            console.error('Error updating booking status:', err);
            const errMsg =
                err.response?.data?.message ||
                'Unable to update booking status.';
            setStatusModalError(errMsg);
            showToast(errMsg, 'error');
        } finally {
            setUpdatingBookingId(null);
        }
    }

    function closeDetails() {
        setSelectedBooking(null);
        setDetailsError('');
    }

    return (
        <main className="admin-bookings-page">
            <header className="admin-bookings-header">
                <div>
                    <p className="admin-bookings-eyebrow">
                        ADMINISTRATION
                    </p>
                    <h1>Booking Management</h1>
                    <p className="admin-bookings-subtitle">
                        View and manage customer vehicle bookings.
                    </p>
                </div>

                <button
                    type="button"
                    className="admin-bookings-refresh"
                    onClick={fetchBookings}
                    disabled={loading}
                >
                    {loading ? 'Loading...' : 'Refresh'}
                </button>
            </header>

            <section className="admin-bookings-toolbar">
                <div className="admin-bookings-search">
                    <label htmlFor="booking-search">
                        Search bookings
                    </label>

                    <input
                        id="booking-search"
                        type="search"
                        placeholder="Booking ID, customer, email, vehicle..."
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                    />
                </div>

                <div className="admin-bookings-filter">
                    <label htmlFor="booking-status-filter">
                        Booking status
                    </label>

                    <select
                        id="booking-status-filter"
                        value={statusFilter}
                        onChange={(event) =>
                            setStatusFilter(event.target.value)
                        }
                    >
                        {STATUSES.map((status) => (
                            <option key={status} value={status}>
                                {status === 'all'
                                    ? 'All statuses'
                                    : status.charAt(0).toUpperCase() +
                                      status.slice(1)}
                            </option>
                        ))}
                    </select>
                </div>
            </section>

            {error && (
                <div className="admin-bookings-error" role="alert">
                    <p>{error}</p>

                    <button type="button" onClick={fetchBookings}>
                        Try again
                    </button>
                </div>
            )}

            <section className="admin-bookings-table-card">
                <div className="admin-bookings-table-heading">
                    <h2>All Bookings</h2>
                    <span>
                        {loading
                            ? 'Loading bookings...'
                            : `${bookings.length} booking(s)`}
                    </span>
                </div>

                <div className="admin-bookings-table-wrapper">
                    <table className="admin-bookings-table">
                        <thead>
                            <tr>
                                <th>ID</th>
                                <th>Customer</th>
                                <th>Vehicle</th>
                                <th>Rental Dates</th>
                                <th>Total Price</th>
                                <th>Booking Status</th>
                                <th>Payment</th>
                                <th>Actions</th>
                            </tr>
                        </thead>

                        <tbody>
                            {!loading &&
                                !error &&
                                bookings.length === 0 && (
                                    <tr>
                                        <td
                                            colSpan="8"
                                            className="admin-bookings-empty"
                                        >
                                            No bookings found.
                                        </td>
                                    </tr>
                                )}

                            {bookings.map((booking) => {
                                const actions = getStatusActions(
                                    booking.status
                                );

                                return (
                                    <tr key={booking.booking_id}>
                                        <td>
                                            <strong>
                                                #{booking.booking_id}
                                            </strong>
                                        </td>

                                        <td>
                                            <div className="admin-bookings-customer">
                                                <strong>
                                                    {booking.customer_name ||
                                                        booking.customer?.name ||
                                                        'Unknown customer'}
                                                </strong>

                                                <span>
                                                    {booking.customer_email ||
                                                        booking.customer?.email ||
                                                        '—'}
                                                </span>
                                            </div>
                                        </td>

                                        <td>
                                            <div className="admin-bookings-vehicle">
                                                <strong>
                                                    {booking.vehicle_name ||
                                                        booking.vehicle?.name ||
                                                        'Unknown vehicle'}
                                                </strong>

                                                <span>
                                                    {booking.vehicle_brand ||
                                                        booking.vehicle?.brand ||
                                                        ''}
                                                </span>
                                            </div>
                                        </td>

                                        <td>
                                            <div className="admin-bookings-dates">
                                                <span>
                                                    {formatDisplayDateTime(
                                                        booking.pickup_datetime || booking.start_date
                                                    )}
                                                </span>

                                                <span>
                                                    to{' '}
                                                    {formatDisplayDateTime(
                                                        booking.return_datetime || booking.end_date
                                                    )}
                                                </span>

                                                {booking.duration && (
                                                    <small style={{ color: 'var(--text-muted)', fontSize: '11px', marginTop: '2px' }}>
                                                        ({booking.duration})
                                                    </small>
                                                )}
                                            </div>
                                        </td>

                                        <td className="admin-bookings-price">
                                            {formatCurrency(
                                                booking.total_price
                                            )}
                                        </td>

                                        <td>
                                            <span
                                                className={`booking-status-badge status-${booking.status}`}
                                            >
                                                {booking.status}
                                            </span>
                                        </td>

                                        <td>
                                            <span
                                                className={`booking-status-badge status-${booking.payment?.payment_status || booking.payment_status || 'unknown'}`}
                                            >
                                                {booking.payment?.payment_status ||
                                                    booking.payment_status ||
                                                    'Not recorded'}
                                            </span>
                                        </td>

                                        <td>
                                            <div className="admin-bookings-actions">
                                                <button
                                                    type="button"
                                                    className="booking-action-button"
                                                    onClick={() =>
                                                        viewBookingDetails(
                                                            booking.booking_id
                                                        )
                                                    }
                                                >
                                                    Details
                                                </button>

                                                <button
                                                    type="button"
                                                    className="booking-action-button booking-action-agreement"
                                                    onClick={() => setAgreementModalBookingId(booking.booking_id)}
                                                    title="View or Generate Digital Rental Agreement"
                                                >
                                                    Agreement
                                                </button>

                                                <button
                                                    type="button"
                                                    className="booking-action-button booking-action-inspection"
                                                    disabled={booking.status === 'cancelled'}
                                                    onClick={() => setInspectionModalBookingId(booking.booking_id)}
                                                    title={
                                                        booking.status === 'cancelled'
                                                            ? 'Vehicle inspection is not available for cancelled bookings'
                                                            : booking.status === 'confirmed'
                                                                ? 'Record or review pickup inspection & vehicle handover'
                                                                : booking.status === 'active'
                                                                    ? 'Record or review return inspection'
                                                                    : 'View vehicle inspection dossier & condition report'
                                                    }
                                                >
                                                    Inspection
                                                </button>

                                                {actions.length > 0 && (
                                                    <button
                                                        type="button"
                                                        className="booking-action-button booking-action-secondary"
                                                        disabled={
                                                            updatingBookingId ===
                                                            booking.booking_id
                                                        }
                                                        onClick={() =>
                                                            openStatusModal(
                                                                booking
                                                            )
                                                        }
                                                    >
                                                        {updatingBookingId ===
                                                        booking.booking_id
                                                            ? 'Updating...'
                                                            : 'Update status'}
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>

                    {loading && (
                        <div className="admin-bookings-loading">
                            Loading bookings...
                        </div>
                    )}
                </div>
            </section>

            {(detailsLoading || selectedBooking || detailsError) && (
                <div
                    className="booking-details-overlay"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) {
                            closeDetails();
                        }
                    }}
                >
                    <section
                        className="booking-details-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="booking-details-title"
                    >
                        <header className="booking-details-modal-header">
                            <h2 id="booking-details-title">
                                Booking Details
                            </h2>

                            <button
                                type="button"
                                onClick={closeDetails}
                                aria-label="Close booking details"
                            >
                                ×
                            </button>
                        </header>

                        {detailsLoading && (
                            <p className="booking-details-message">
                                Loading booking details...
                            </p>
                        )}

                        {detailsError && (
                            <p
                                className="booking-details-error"
                                role="alert"
                            >
                                {detailsError}
                            </p>
                        )}

                        {selectedBooking && (
                            <div className="booking-details-content">
                                <div className="booking-details-summary">
                                    <strong>
                                        Booking #{selectedBooking.booking_id}
                                    </strong>

                                    <span
                                        className={`booking-status-badge status-${selectedBooking.status}`}
                                    >
                                        {selectedBooking.status}
                                    </span>
                                </div>

                                <h3>Customer</h3>
                                <p>
                                    <strong>Name:</strong>{' '}
                                    {selectedBooking.customer_name ||
                                        selectedBooking.customer?.name ||
                                        '—'}
                                </p>
                                <p>
                                    <strong>Email:</strong>{' '}
                                    {selectedBooking.customer_email ||
                                        selectedBooking.customer?.email ||
                                        '—'}
                                </p>

                                <h3>Vehicle</h3>
                                <p>
                                    <strong>Vehicle:</strong>{' '}
                                    {selectedBooking.vehicle_name ||
                                        selectedBooking.vehicle?.name ||
                                        '—'}
                                </p>
                                <p>
                                    <strong>Brand:</strong>{' '}
                                    {selectedBooking.vehicle_brand ||
                                        selectedBooking.vehicle?.brand ||
                                        '—'}
                                </p>
                                <p>
                                    <strong>Category:</strong>{' '}
                                    {selectedBooking.category_name ||
                                        selectedBooking.vehicle?.category ||
                                        '—'}
                                </p>

                                <h3>Rental</h3>
                                <p>
                                    <strong>Pickup:</strong>{' '}
                                    {formatDisplayDateTime(selectedBooking.pickup_datetime || selectedBooking.start_date)}
                                </p>
                                <p>
                                    <strong>Return:</strong>{' '}
                                    {formatDisplayDateTime(selectedBooking.return_datetime || selectedBooking.end_date)}
                                </p>
                                <p>
                                    <strong>Duration:</strong>{' '}
                                    {selectedBooking.duration ||
                                        calculateRentalDuration(
                                            selectedBooking.pickup_datetime || selectedBooking.start_date,
                                            selectedBooking.return_datetime || selectedBooking.end_date
                                        ).display || '—'}
                                </p>
                                <p>
                                    <strong>Total:</strong>{' '}
                                    {formatCurrency(
                                        selectedBooking.total_price
                                    )}
                                </p>
                                <p>
                                    <strong>Created:</strong>{' '}
                                    {formatDisplayDateTime(selectedBooking.created_at)}
                                </p>

                                <h3>Payment</h3>
                                {selectedBooking.payment ? (
                                    <>
                                        <p>
                                            <strong>Status:</strong>{' '}
                                            {selectedBooking.payment.payment_status ||
                                                '—'}
                                        </p>
                                        <p>
                                            <strong>Method:</strong>{' '}
                                            {selectedBooking.payment.payment_method ||
                                                '—'}
                                        </p>
                                        <p>
                                            <strong>Amount:</strong>{' '}
                                            {formatCurrency(
                                                selectedBooking.payment.amount ??
                                                selectedBooking.payment.payment_amount
                                            )}
                                        </p>
                                        <p>
                                            <strong>Paid at:</strong>{' '}
                                            {formatDate(
                                                selectedBooking.payment.paid_at
                                            )}
                                        </p>
                                    </>
                                ) : (
                                    <p>No payment record is available.</p>
                                )}

                                <div className="booking-details-action-bar" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '16px' }}>
                                    <button
                                        type="button"
                                        className="booking-action-button booking-action-agreement"
                                        onClick={() => setAgreementModalBookingId(selectedBooking.booking_id)}
                                        title="View Digital Rental Agreement"
                                    >
                                        Rental Agreement
                                    </button>

                                    <button
                                        type="button"
                                        className="booking-action-button booking-action-inspection"
                                        disabled={selectedBooking.status === 'cancelled'}
                                        onClick={() => setInspectionModalBookingId(selectedBooking.booking_id)}
                                        title={selectedBooking.status === 'cancelled' ? 'Inspection not applicable for cancelled bookings' : 'Open Vehicle Inspection'}
                                    >
                                        Vehicle Inspection
                                    </button>

                                    {getStatusActions(
                                        selectedBooking.status
                                    ).length > 0 && (
                                        <button
                                            type="button"
                                            className="booking-details-update-button"
                                            disabled={
                                                updatingBookingId ===
                                                selectedBooking.booking_id
                                            }
                                            onClick={() =>
                                                openStatusModal(
                                                    selectedBooking
                                                )
                                            }
                                        >
                                            Update booking status
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
                    </section>
                </div>
            )}

            {/* Booking Status Update Modal */}
            {statusModalBooking && (
                <div
                    className="booking-details-overlay"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) {
                            closeStatusModal();
                        }
                    }}
                >
                    <section
                        className="booking-status-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="status-modal-title"
                    >
                        <header className="booking-details-modal-header">
                            <div>
                                <p className="status-modal-eyebrow">BOOKING LIFECYCLE</p>
                                <h2 id="status-modal-title">
                                    Update Booking #{statusModalBooking.booking_id}
                                </h2>
                            </div>

                            <button
                                type="button"
                                onClick={closeStatusModal}
                                disabled={Boolean(updatingBookingId)}
                                aria-label="Close update status modal"
                            >
                                <X size={18} />
                            </button>
                        </header>

                        <form className="booking-status-modal-body" onSubmit={handleConfirmStatusUpdate}>
                            <div className="status-modal-meta-card">
                                <div className="meta-row">
                                    <span>Customer</span>
                                    <strong>
                                        {statusModalBooking.customer_name ||
                                            statusModalBooking.customer?.name ||
                                            'Customer'}
                                    </strong>
                                </div>
                                <div className="meta-row">
                                    <span>Vehicle</span>
                                    <strong>
                                        {statusModalBooking.vehicle_brand ||
                                            statusModalBooking.vehicle?.brand ||
                                            ''}{' '}
                                        {statusModalBooking.vehicle_name ||
                                            statusModalBooking.vehicle?.name ||
                                            'Vehicle'}
                                    </strong>
                                </div>
                                <div className="meta-row">
                                    <span>Current Status</span>
                                    <span className={`booking-status-badge status-${statusModalBooking.status}`}>
                                        {statusModalBooking.status}
                                    </span>
                                </div>
                            </div>

                            <div className="status-select-group">
                                <label htmlFor="booking-next-status">New Booking Status</label>
                                <div className="status-select-row">
                                    <select
                                        id="booking-next-status"
                                        value={nextStatusValue}
                                        onChange={(e) => {
                                            setNextStatusValue(e.target.value);
                                            setConfirmImportantChange(false);
                                            setStatusModalError('');
                                        }}
                                        disabled={Boolean(updatingBookingId)}
                                        required
                                    >
                                        <option value="" disabled>
                                            Select new status...
                                        </option>
                                        {getStatusActions(statusModalBooking.status).map((st) => (
                                            <option key={st} value={st}>
                                                {st.charAt(0).toUpperCase() + st.slice(1)}
                                            </option>
                                        ))}
                                    </select>

                                    {nextStatusValue && (
                                        <span className={`booking-status-badge status-${nextStatusValue}`}>
                                            {nextStatusValue}
                                        </span>
                                    )}
                                </div>
                            </div>

                            {nextStatusValue && (
                                <div
                                    className={`status-confirmation-callout ${
                                        nextStatusValue === 'cancelled'
                                            ? 'callout-danger'
                                            : nextStatusValue === 'completed'
                                                ? 'callout-warning'
                                                : 'callout-info'
                                    }`}
                                >
                                    <div className="callout-title-row">
                                        <AlertTriangle size={16} />
                                        <strong>
                                            Transition: {statusModalBooking.status} → {nextStatusValue}
                                        </strong>
                                    </div>
                                    <p>{getStatusDescription(nextStatusValue)}</p>

                                    {(nextStatusValue === 'cancelled' || nextStatusValue === 'completed') && (
                                        <label className="status-confirm-checkbox">
                                            <input
                                                type="checkbox"
                                                checked={confirmImportantChange}
                                                onChange={(e) => {
                                                    setConfirmImportantChange(e.target.checked);
                                                    setStatusModalError('');
                                                }}
                                                disabled={Boolean(updatingBookingId)}
                                            />
                                            <span>
                                                Yes, I confirm updating Booking #{statusModalBooking.booking_id} to{' '}
                                                <strong>{nextStatusValue}</strong>.
                                            </span>
                                        </label>
                                    )}
                                </div>
                            )}

                            {statusModalError && (
                                <div className="status-modal-error" role="alert">
                                    {statusModalError}
                                </div>
                            )}

                            <footer className="status-modal-footer">
                                <button
                                    type="button"
                                    className="status-modal-cancel-btn"
                                    onClick={closeStatusModal}
                                    disabled={Boolean(updatingBookingId)}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="status-modal-submit-btn"
                                    disabled={
                                        Boolean(updatingBookingId) ||
                                        !nextStatusValue ||
                                        nextStatusValue === statusModalBooking.status ||
                                        ((nextStatusValue === 'cancelled' || nextStatusValue === 'completed') &&
                                            !confirmImportantChange)
                                    }
                                >
                                    {updatingBookingId === statusModalBooking.booking_id ? (
                                        <>
                                            <RefreshCw size={15} className="spin-icon" />
                                            <span>Updating...</span>
                                        </>
                                    ) : (
                                        <span>Update Status</span>
                                    )}
                                </button>
                            </footer>
                        </form>
                    </section>
                </div>
            )}

            {/* Digital Rental Agreement Modal */}
            {agreementModalBookingId && (
                <AgreementModal
                    bookingId={agreementModalBookingId}
                    onClose={() => setAgreementModalBookingId(null)}
                    onAgreementAccepted={() => {
                        fetchBookings();
                        if (selectedBooking && selectedBooking.booking_id === agreementModalBookingId) {
                            viewBookingDetails(agreementModalBookingId);
                        }
                    }}
                />
            )}

            {/* Vehicle Inspection Modal */}
            {inspectionModalBookingId && (
                <InspectionModal
                    bookingId={inspectionModalBookingId}
                    isAdmin={true}
                    onClose={() => setInspectionModalBookingId(null)}
                    onInspectionUpdated={() => {
                        fetchBookings();
                        if (selectedBooking && selectedBooking.booking_id === inspectionModalBookingId) {
                            viewBookingDetails(inspectionModalBookingId);
                        }
                    }}
                />
            )}
        </main>
    );
}

export default AdminBookings;