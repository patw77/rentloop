import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { countsTowardOutstanding } from '../utils/paymentStatus'

function peso(n) {
  return `PHP ${Number(n || 0).toLocaleString()}`
}

export function exportPaymentStatement({ tenant, property, periodLabel, monthSummaries, transactions }) {
  const doc = new jsPDF()

  const rent = Number(tenant?.rent || 0)
  const propertyAddress = property?.address || 'N/A'
  const dueDay = tenant?.due_day || '-'
  const tenantName = tenant?.name || 'Unknown'
  const tenantPhone = tenant?.phone || ''
  const safePeriodLabel = periodLabel || 'N/A'
  const safeMonthSummaries = monthSummaries || []
  const safeTransactions = transactions || []

  doc.setFontSize(16)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(20, 20, 20)
  doc.text('RentLoop', 14, 18)
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(120, 120, 120)
  doc.text('Payment Statement', 14, 23)

  doc.setDrawColor(20, 20, 20)
  doc.setLineWidth(0.6)
  doc.line(14, 28, 196, 28)
  doc.setLineWidth(0.2)

  doc.setFontSize(9)
  doc.setTextColor(60, 60, 60)

  const labelX = 14
  const valueX = 50
  let y = 36

  const infoLines = [
    ['Tenant', tenantName],
    ['Contact', tenantPhone || '-'],
    ['Property', propertyAddress],
    ['Monthly Rent', rent > 0 ? peso(rent) : 'No rent set'],
    ['Due Day', `Day ${dueDay} of each month`],
    ['Period', safePeriodLabel],
  ]

  infoLines.forEach(([label, value]) => {
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(20, 20, 20)
    doc.text(`${label}:`, labelX, y)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(60, 60, 60)
    doc.text(String(value), valueX, y)
    y += 6
  })

  doc.setDrawColor(210, 210, 210)
  doc.line(14, y + 2, 196, y + 2)
  y += 10

  const totalPaid = safeMonthSummaries.reduce((s, m) => s + (m.totalPaid || 0), 0)
  const totalExpected = safeMonthSummaries.filter(m => !m.notApplicable).reduce((s, m) => s + (m.monthRent || 0), 0)
  const outstanding = safeMonthSummaries.filter(countsTowardOutstanding).reduce((s, m) => s + Math.max(m.balance || 0, 0), 0)
  const advancePaid = safeMonthSummaries.filter(m => m.status === 'advance').reduce((s, m) => s + (m.totalPaid || 0), 0)

  doc.setFontSize(9)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(20, 20, 20)
  doc.text('Total Expected:', labelX, y)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(60, 60, 60)
  doc.text(peso(totalExpected), valueX, y)
  y += 6

  doc.setFont('helvetica', 'bold')
  doc.setTextColor(20, 20, 20)
  doc.text('Total Collected:', labelX, y)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(60, 60, 60)
  doc.text(peso(totalPaid), valueX, y)
  y += 6

  if (advancePaid > 0) {
    doc.setFontSize(8)
    doc.setTextColor(110, 110, 110)
    doc.text(`includes ${peso(advancePaid)} advance`, valueX, y)
    doc.setFontSize(9)
    doc.setTextColor(60, 60, 60)
    y += 6
  }

  y += 4

  const boxY = y - 5
  const boxHeight = 14
  doc.setDrawColor(20, 20, 20)
  doc.setLineWidth(0.5)
  doc.rect(14, boxY, 90, boxHeight)
  doc.setFontSize(9)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(20, 20, 20)
  doc.text('OUTSTANDING BALANCE', 18, boxY + 6)
  doc.setFontSize(13)
  doc.text(peso(outstanding), 18, boxY + 11.5)
  doc.setLineWidth(0.2)

  y = boxY + boxHeight + 10

  const monthRows = safeMonthSummaries.map(m => {
    let status = m.status === 'paid' ? 'Paid' :
                 m.status === 'late' ? 'Late' :
                 m.status === 'partial' ? 'Partial' :
                 m.status === 'advance' ? 'Advance' :
                 m.status === 'outOfTerm' ? 'Out of term' :
                 m.status === 'due' ? 'Due' :
                 m.status === 'noRent' ? 'No rent set' :
                 m.status === 'future' ? '-' : 'Unpaid'
    return [
      m.label || `${m.month}/${m.year}`,
      !m.notApplicable && m.status !== 'noRent' ? peso(m.monthRent || 0) : '-',
      m.totalPaid > 0 ? peso(m.totalPaid) : '-',
      // Blank for due months, so this column reconciles with the outstanding balance box.
      countsTowardOutstanding(m) && m.balance > 0 ? peso(m.balance) : '-',
      status
    ]
  })

  autoTable(doc, {
    startY: y,
    head: [['Month', 'Expected', 'Paid', 'Balance', 'Status']],
    body: monthRows,
    theme: 'grid',
    styles: { overflow: 'visible', lineColor: [210, 210, 210], lineWidth: 0.2 },
    headStyles: {
      fillColor: [40, 40, 40],
      textColor: 255,
      fontSize: 8.5,
      fontStyle: 'bold',
      halign: 'left'
    },
    bodyStyles: { fontSize: 8.5, cellPadding: 3, textColor: [40, 40, 40] },
    columnStyles: {
      0: { cellWidth: 32 },
      1: { cellWidth: 36, halign: 'right' },
      2: { cellWidth: 36, halign: 'right' },
      3: { cellWidth: 36, halign: 'right' },
      4: { cellWidth: 22, halign: 'center', fontStyle: 'bold' }
    },
    didParseCell: function (data) {
      if (data.section === 'body' && data.column.index === 4) {
        const val = data.cell.raw
        if (val === 'Unpaid') {
          data.cell.styles.textColor = [180, 30, 30]
        } else if (val === 'Late') {
          data.cell.styles.textColor = [40, 40, 40]
        } else if (val === '-' || val === 'No rent set') {
          data.cell.styles.textColor = [170, 170, 170]
        } else {
          data.cell.styles.textColor = [40, 40, 40]
        }
      }
      if (data.section === 'body') {
        const statusVal = data.row.raw[4]
        if (statusVal === 'Unpaid' && data.column.index !== 4) {
          data.cell.styles.fillColor = [250, 242, 242]
        }
      }
    }
  })

  const txnY = doc.lastAutoTable.finalY + 12
  let startTxnY
  if (txnY > 240) {
    doc.addPage()
    startTxnY = 20
  } else {
    startTxnY = txnY
  }

  doc.setFontSize(10)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(20, 20, 20)
  doc.text(`Transaction History`, 14, startTxnY)
  doc.setFontSize(8)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(140, 140, 140)
  doc.text(safePeriodLabel, 14, startTxnY + 5)

  const sortedTxns = [...safeTransactions].sort((a, b) =>
    (a.date_received || '').localeCompare(b.date_received || '')
  )

  if (sortedTxns.length > 0) {
    const txnRows = sortedTxns.map(t => [
      t.date_received || '-',
      peso(t.total_amount),
      t.ref_no || '-',
      t.allocationLabel || '-',
      t.note || '-'
    ])

    autoTable(doc, {
      startY: startTxnY + 9,
      head: [['Date Received', 'Amount', 'Reference #', 'Allocated To', 'Note']],
      body: txnRows,
      theme: 'grid',
      tableWidth: 'wrap',
      styles: { overflow: 'linebreak', lineColor: [210, 210, 210], lineWidth: 0.2 },
      headStyles: {
        fillColor: [40, 40, 40],
        textColor: 255,
        fontSize: 8,
        fontStyle: 'bold'
      },
      bodyStyles: { fontSize: 7.5, cellPadding: 2.5, valign: 'top', textColor: [40, 40, 40] },
      columnStyles: {
        0: { cellWidth: 22 },
        1: { cellWidth: 22, halign: 'right' },
        2: { cellWidth: 30 },
        3: { cellWidth: 58 },
        4: { cellWidth: 50 }
      }
    })
  } else {
    doc.setFontSize(9)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(150, 150, 150)
    doc.text('No transactions in this period.', 14, startTxnY + 14)
  }

  const finalY = doc.lastAutoTable ? doc.lastAutoTable.finalY : startTxnY + 20
  let sigY = finalY + 20
  if (sigY > 270) {
    doc.addPage()
    sigY = 30
  }
  doc.setDrawColor(150, 150, 150)
  doc.line(14, sigY, 80, sigY)
  doc.setFontSize(8)
  doc.setTextColor(120, 120, 120)
  doc.text('Prepared by', 14, sigY + 5)

  const pageCount = doc.internal.getNumberOfPages()
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i)
    doc.setDrawColor(220, 220, 220)
    doc.line(14, 285, 196, 285)
    doc.setFontSize(7.5)
    doc.setTextColor(150, 150, 150)
    doc.text(
      `Generated by RentLoop on ${new Date().toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' })}`,      14,
      290
    )
    doc.text(`Page ${i} of ${pageCount}`, 196 - 22, 290)
  }

  const safeFileLabel = safePeriodLabel.replace(/\s+/g, '-')
  const safeTenantName = tenantName.replace(/\s+/g, '-')
  doc.save(`RentLoop-${safeTenantName}-${safeFileLabel}.pdf`)}

export function exportAnnualSummaryPdf({ year, totals, propertySummaries, chartData }) {
  const doc = new jsPDF()

  doc.setFontSize(16)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(20, 20, 20)
  doc.text('RentLoop', 14, 18)

  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(120, 120, 120)
  doc.text(`Annual Summary — ${year}`, 14, 23)

  doc.setDrawColor(20, 20, 20)
  doc.setLineWidth(0.6)
  doc.line(14, 28, 196, 28)
  doc.setLineWidth(0.2)

  autoTable(doc, {
    startY: 36,
    body: [
      ['Total Expected',   peso(totals.expected)],
      ['Total Collected',  peso(totals.collected)],
      ['Outstanding',      peso(totals.outstanding)],
      ['Total Expenses',   peso(totals.expenses)],
      ['Net Income',       peso(totals.net)],
    ],
    theme: 'plain',
    styles: { fontSize: 9, cellPadding: 3 },
    columnStyles: {
      0: { fontStyle: 'bold', textColor: [20, 20, 20], cellWidth: 130 },
      1: { halign: 'right',   textColor: [60, 60, 60],  cellWidth: 52 },
    },
  })

  const propY = doc.lastAutoTable.finalY + 10
  doc.setFontSize(10)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(20, 20, 20)
  doc.text('Property Breakdown', 14, propY)

  const propRows = propertySummaries.map(({ prop, expected, collected, outstanding, expenses: pExp, net }) => [
    prop.address + (prop.type ? ` (${prop.type})` : ''),
    peso(expected),
    peso(collected),
    outstanding > 0 ? peso(outstanding) : '—',
    pExp > 0 ? peso(pExp) : '—',
    peso(net),
  ])
  propRows.push([
    'TOTAL',
    peso(totals.expected),
    peso(totals.collected),
    totals.outstanding > 0 ? peso(totals.outstanding) : '—',
    totals.expenses > 0 ? peso(totals.expenses) : '—',
    peso(totals.net),
  ])

  autoTable(doc, {
    startY: propY + 6,
    head: [['Property', 'Expected', 'Collected', 'Outstanding', 'Expenses', 'Net']],
    body: propRows,
    theme: 'grid',
    styles: { overflow: 'linebreak', lineColor: [210, 210, 210], lineWidth: 0.2 },
    headStyles: { fillColor: [40, 40, 40], textColor: 255, fontSize: 8, fontStyle: 'bold', halign: 'left' },
    bodyStyles: { fontSize: 8, cellPadding: 2.5, textColor: [40, 40, 40] },
    columnStyles: {
      0: { cellWidth: 52 },
      1: { cellWidth: 26, halign: 'right' },
      2: { cellWidth: 26, halign: 'right' },
      3: { cellWidth: 26, halign: 'right' },
      4: { cellWidth: 26, halign: 'right' },
      5: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
    },
    didParseCell(data) {
      if (data.section === 'body' && data.row.index === propRows.length - 1) {
        data.cell.styles.fillColor = [245, 245, 245]
        data.cell.styles.fontStyle = 'bold'
      }
    },
  })

  let monthY = doc.lastAutoTable.finalY + 12
  if (monthY > 230) { doc.addPage(); monthY = 20 }

  doc.setFontSize(10)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(20, 20, 20)
  doc.text('Month by Month', 14, monthY)

  const monthRows = chartData.map(d => {
    const balance = Math.max(d.Expected - d.Collected, 0)
    return [
      d.month,
      d.Expected > 0 ? peso(d.Expected) : '—',
      d.Collected > 0 ? peso(d.Collected) : '—',
      balance > 0 ? peso(balance) : '—',
    ]
  })

  autoTable(doc, {
    startY: monthY + 6,
    head: [['Month', 'Expected', 'Collected', 'Balance']],
    body: monthRows,
    theme: 'grid',
    styles: { overflow: 'visible', lineColor: [210, 210, 210], lineWidth: 0.2 },
    headStyles: { fillColor: [40, 40, 40], textColor: 255, fontSize: 8.5, fontStyle: 'bold', halign: 'left' },
    bodyStyles: { fontSize: 8.5, cellPadding: 3, textColor: [40, 40, 40] },
    columnStyles: {
      0: { cellWidth: 24 },
      1: { cellWidth: 52, halign: 'right' },
      2: { cellWidth: 52, halign: 'right' },
      3: { cellWidth: 54, halign: 'right' },
    },
  })

  const pageCount = doc.internal.getNumberOfPages()
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i)
    doc.setDrawColor(220, 220, 220)
    doc.line(14, 285, 196, 285)
    doc.setFontSize(7.5)
    doc.setTextColor(150, 150, 150)
    doc.text(
      `Generated by RentLoop on ${new Date().toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' })}`,
      14, 290
    )
    doc.text(`Page ${i} of ${pageCount}`, 196 - 22, 290)
  }

  doc.save(`RentLoop-Annual-Summary-${year}.pdf`)
}
