package com.concept.admissions.app;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;

/**
 * The page the calling agent answers from.
 *
 * <p>Nutaan reads this address fresh on every call and answers only from what
 * it says, so it is written for that reader: plain text, one fact per line, and
 * an explicit instruction for everything not on it. The fee lines come from the
 * school's fee plans, so the figure a parent hears on the phone is the figure
 * the ledger will bill; the school's own wording covers everything else.
 */
public final class AdmissionInfoText {

    private AdmissionInfoText() {}

    public record FeeLine(String grade, BigDecimal annualAmount) {}

    public record Input(String schoolName, boolean admissionsOpen, List<String> grades, List<FeeLine> fees,
                        String eligibility, String importantDates, String feeNotes,
                        String contactDetails, String extraInfo, LocalDate asOf) {}

    public static String build(Input in) {
        StringBuilder out = new StringBuilder();
        String school = blank(in.schoolName()) ? "the school" : in.schoolName().trim();
        out.append("Admissions information for ").append(school).append('\n');
        out.append("Last updated: ").append(in.asOf()).append("\n\n");

        out.append("HOW TO ANSWER\n");
        out.append("- Answer only from this page. Do not guess fees, seats, dates or rules.\n");
        out.append("- If the caller asks something not covered here, say the admissions team will call them back with the answer.\n");
        out.append("- Always collect: parent's name, child's name, class wanted, and the best phone number to call back.\n");
        out.append("- Never promise a seat or a discount.\n\n");

        out.append("ADMISSIONS\n");
        out.append(in.admissionsOpen()
                ? "- Admissions are open.\n"
                : "- Admissions are currently closed. Take the caller's details so the school can contact them when they open.\n");
        if (in.grades() != null && !in.grades().isEmpty()) {
            out.append("- Classes at this school: ").append(String.join(", ", in.grades())).append(".\n");
        }
        out.append('\n');

        if (in.fees() != null && !in.fees().isEmpty()) {
            NumberFormat rupees = NumberFormat.getNumberInstance(new Locale("en", "IN"));
            rupees.setMaximumFractionDigits(0);
            out.append("ANNUAL FEES (current year)\n");
            for (FeeLine f : in.fees()) {
                out.append("- ").append(f.grade()).append(": Rs ").append(rupees.format(f.annualAmount())).append(" per year\n");
            }
            out.append('\n');
        }
        section(out, "MORE ABOUT FEES", in.feeNotes());
        section(out, "ELIGIBILITY", in.eligibility());
        section(out, "IMPORTANT DATES", in.importantDates());
        section(out, "CONTACT", in.contactDetails());
        section(out, "OTHER INFORMATION", in.extraInfo());
        return out.toString().trim() + "\n";
    }

    private static void section(StringBuilder out, String heading, String body) {
        if (blank(body)) return;
        out.append(heading).append('\n').append(body.trim()).append("\n\n");
    }

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }
}
