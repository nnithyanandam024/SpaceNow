package com.spacenow.service;

import com.spacenow.domain.VerificationLogEntity;
import com.spacenow.repository.VerificationLogRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class BookingEventListener {

    private static final Logger log = LoggerFactory.getLogger(BookingEventListener.class);
    private final VerificationLogRepository verificationLogRepository;

    public BookingEventListener(VerificationLogRepository verificationLogRepository) {
        this.verificationLogRepository = verificationLogRepository;
    }

    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onBookingConfirmed(BookingConfirmedEvent event) {
        log.info(
                "Async post-commit receipt dispatched for bookingCode={} userId={} amount={}",
                event.bookingCode(), event.userId(), event.amount()
        );

        VerificationLogEntity audit = new VerificationLogEntity();
        audit.setBookingId(event.bookingId());
        audit.setAction("BOOKING_CONFIRMED");
        audit.setStatus("SUCCESS");
        audit.setRemarks("Digital receipt & QR pass generated for " + event.bookingCode());
        verificationLogRepository.save(audit);
    }
}
