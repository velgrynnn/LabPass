import * as XLSX from 'xlsx';

const DAYS = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu'
];

const EVENT_LABELS = {
  REQUESTED: 'Pengajuan peminjaman',
  approve: 'Pengajuan disetujui',
  reject: 'Pengajuan ditolak',
  cancel: 'Peminjaman dibatalkan',
  handover: 'Persiapan serah terima',
  'confirm-pickup': 'Pengambilan alat',
  'request-return': 'Pengajuan pengembalian',
  'inspect-return': 'Pemeriksaan alat',
  'confirm-return': 'Pengembalian selesai',
  attachment: 'Penambahan foto bukti'
};

function getWeek(selectedDate) {
  const date = new Date(selectedDate + 'T00:00:00Z');

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(selectedDate) ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== selectedDate
  ) {
    throw Object.assign(
      new Error('Tanggal tidak valid.'),
      { status: 400 }
    );
  }

  const day = date.getUTCDay();
  const offset = (day + 6) % 7;

  date.setUTCDate(date.getUTCDate() - offset);

  return DAYS.map((name, index) => {
    const d = new Date(date);
    d.setUTCDate(d.getUTCDate() + index);

    return {
      name,
      date: d.toISOString().slice(0, 10)
    };
  });
}

export async function exportLogbook(db, selectedDate) {
  const week = getWeek(selectedDate);

  const start = new Date(
    week[0].date + 'T00:00:00+07:00'
  );

  const end = new Date(
    week[5].date + 'T00:00:00+07:00'
  );

  end.setUTCDate(end.getUTCDate() + 1);

  const rows = await db.prepare(`
    SELECT
      e.id AS event_id,
      e.created_at,
      e.type,
      e.note,
      l.id AS loan_id,
      l.purpose,
      l.lecturer,
      coalesce(l.borrower_name_snapshot, u.name) AS borrower_name,
      u.nim,
      coalesce(l.asset_code_snapshot, a.code, a.id) AS asset_code,
      coalesce(l.asset_name_snapshot, a.name) AS asset_name,
      a.inventory_number,
      actor.name AS actor_name

    FROM loan_events e
    JOIN loans l ON e.loan_id = l.id
    JOIN users u ON l.borrower_id = u.id
    JOIN assets a ON l.asset_id = a.id
    LEFT JOIN users actor ON e.actor_id = actor.id

    WHERE e.created_at >= ?
      AND e.created_at < ?

    ORDER BY e.created_at ASC, e.id ASC
  `).all(
    start.toISOString(),
    end.toISOString()
  );

  const workbook = XLSX.utils.book_new();

  const dateFormatter = new Intl.DateTimeFormat(
    'en-CA',
    {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }
  );

  const timeFormatter = new Intl.DateTimeFormat(
    'id-ID',
    {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    }
  );

  for (const day of week) {

    const dailyRows = rows.filter(row => {
      const parts = dateFormatter.formatToParts(
        new Date(row.created_at)
      );

      const values = Object.fromEntries(
        parts.map(p => [p.type, p.value])
      );

      const localDate =
        `${values.year}-${values.month}-${values.day}`;

      return localDate === day.date;
    });

    const data = [
      ['LOGBOOK LABORATORIUM RADAR'],
      [`${day.name}, ${day.date}`],
      [],
      [
        'No.',
        'Tanggal',
        'Jam WIB',
        'Nama Peminjam',
        'NIM',
        'Kode Alat',
        'Nama Alat',
        'No. Inventaris',
        'Tujuan Peminjaman',
        'Dosen',
        'Aktivitas',
        'Pelaksana',
        'Catatan',
        'ID Peminjaman'
      ],

      ...dailyRows.map((row, index) => [
        index + 1,
        day.date,
        timeFormatter.format(new Date(row.created_at)),
        row.borrower_name,
        row.nim || '',
        row.asset_code,
        row.asset_name,
        row.inventory_number || '',
        row.purpose || '',
        row.lecturer || '',
        EVENT_LABELS[row.type] || row.type,
        row.actor_name || '',
        row.note || '',
        row.loan_id
      ])
    ];

    if (dailyRows.length === 0) {
      data.push(['Tidak ada aktivitas']);
    }

    // Batas maksimum baris format XLS lama.
    if (data.length > 65536) {
      throw Object.assign(
        new Error('Data terlalu banyak untuk format XLS.'),
        { status: 400 }
      );
    }

    const sheet = XLSX.utils.aoa_to_sheet(data);

    sheet['!cols'] = [
      { wch: 6 },
      { wch: 14 },
      { wch: 13 },
      { wch: 26 },
      { wch: 15 },
      { wch: 18 },
      { wch: 28 },
      { wch: 20 },
      { wch: 35 },
      { wch: 25 },
      { wch: 28 },
      { wch: 25 },
      { wch: 45 },
      { wch: 24 }
    ];

    sheet['!merges'] = [
      {
        s: { r: 0, c: 0 },
        e: { r: 0, c: 13 }
      },
      {
        s: { r: 1, c: 0 },
        e: { r: 1, c: 13 }
      }
    ];

    XLSX.utils.book_append_sheet(
      workbook,
      sheet,
      day.name
    );
  }

  const buffer = XLSX.write(workbook, {
    bookType: 'biff8',
    type: 'buffer'
  });

  return {
    buffer,
    filename: `Logbook-LabPass-${week[0].date}.xls`
  };
}