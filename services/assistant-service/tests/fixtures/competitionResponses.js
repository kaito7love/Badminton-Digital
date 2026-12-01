// Response THẬT của cổng thi đấu (server thử chạy `main` + seed:demo, 01/12/2026, tài khoản khách demo), rút bớt;
// `meTournaments` / `meSessions` dựng đúng schema OpenAPI của service (`/v1/me/tournaments`, `MySession`) vì khách demo chưa đăng ký gì.
module.exports = {
  me: {
    id: '01a228a8-9968-738a-888a-24e3988c5675', externalRef: 'bd:customer:1', displayName: 'Nguyễn Văn Khách', nickname: null, publicName: 'Khách N.',
    contactPhone: '0901111111', gender: null, birthYear: 1995, visibility: 'members', status: 'active',
    ratings: { singles: null, doubles: null }, flags: [], latestAssessment: null, ranking: { rating: {}, points: {} }
  },
  meRated: {
    id: 'p2', displayName: 'Trần Thị Bảy', contactPhone: '0902222222', gender: 'female',
    ratings: {
      singles: null,
      doubles: { rating: 3.42, level: 'Trung bình khá', levelCode: 'B', ratedMatches: 4, reliability: 38, provisional: true, verified: false, pairingRating: 3.3, lastMatchAt: '2026-11-27T13:00:00.000Z' }
    }
  },
  publicTournaments: {
    items: [
      {
        id: 't-done', organizerRef: 'bd:branch:1', name: 'Mở rộng đôi nam nữ tháng 8 — Chi nhánh 1', startsOn: '2026-10-20', startTime: null, tier: 'open', discipline: 'doubles',
        genderRule: 'mixed', pairingMode: 'random_balanced', maxEntries: null, entryFee: 0, ratingRule: null, format: 'groups_knockout', rated: true, ranked: true,
        status: 'finalized', registration: { open: false, needsPartner: false, registered: 24, waitlisted: 0, held: 0, maxEntries: null, spotsLeft: null }
      },
      {
        id: 't-open', organizerRef: 'bd:branch:2', name: 'Đôi nam CLB tháng 12 — Chi nhánh 2', startsOn: '2026-12-13', startTime: '08:00', tier: 'club', discipline: 'doubles',
        genderRule: 'men', pairingMode: 'fixed', maxEntries: 16, entryFee: 200000, ratingRule: { scope: 'player', min: 2.5, max: 4.5 }, format: 'knockout', rated: true, ranked: true,
        status: 'open', registration: { open: true, needsPartner: true, registered: 11, waitlisted: 0, held: 1, maxEntries: 16, spotsLeft: 4 }
      },
      {
        id: 't-drawn', organizerRef: 'bd:branch:1', name: 'Đơn nữ tháng 12', startsOn: '2026-12-06', tier: 'club', discipline: 'singles', genderRule: 'women', pairingMode: 'fixed',
        entryFee: 0, ratingRule: null, format: 'round_robin', rated: true, status: 'drawn', registration: { open: false, registered: 8, waitlisted: 2, maxEntries: 8, spotsLeft: 0 }
      }
    ]
  },
  publicSessions: {
    items: [
      { id: 's-closed', organizerRef: 'bd:branch:1', name: 'Giao lưu tối thứ Sáu — Chi nhánh 1', startsAt: '2026-11-27T12:00:00.000Z', format: 'doubles', entryFee: 0, rated: true, status: 'closed', players: { present: 15 }, signup: { open: false, maxPlayers: null, registered: 0, waitlisted: 0, spotsLeft: null } },
      { id: 's-week', organizerRef: 'bd:branch:1', name: 'Giao lưu cuối tuần — Chi nhánh 1 (đăng ký online)', startsAt: '2026-12-06T11:30:00.000Z', format: 'doubles', entryFee: 50000, rated: false, status: 'open', players: { present: 0 }, signup: { open: true, maxPlayers: 12, registered: 8, waitlisted: 0, spotsLeft: 4 } }
    ]
  },
  meTournaments: {
    items: [
      {
        tournament: { id: 't-open', name: 'Đôi nam CLB tháng 12 — Chi nhánh 2', startsOn: '2026-12-13', status: 'open' },
        entryStatus: 'registered', teamId: 'team-1', partnerPlayerId: 'p-partner-uuid', upcomingMatches: 0, playedMatches: 0, placement: null
      },
      {
        tournament: { id: 't-done', name: 'Mở rộng đôi nam nữ tháng 8 — Chi nhánh 1', startsOn: '2026-10-20', status: 'finalized' },
        entryStatus: 'registered', teamId: 'team-2', partnerPlayerId: null, upcomingMatches: 0, playedMatches: 4, placement: { from: 3, to: 4, label: 'Đồng hạng 3' }
      }
    ]
  },
  meSessions: {
    items: [{ session: { id: 's-week', name: 'Giao lưu cuối tuần — Chi nhánh 1 (đăng ký online)', startsAt: '2026-12-06T11:30:00.000Z' }, signup: { status: 'waitlisted', waitlistPosition: 2 } }]
  }
};
