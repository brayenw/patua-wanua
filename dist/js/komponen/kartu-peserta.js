const programNames = ['PATUA', 'WANUA'];
const number = new Intl.NumberFormat('id-ID');

export function createParticipantCards(programs, entries) {
  const cards = programNames.map(name => ({
    name,
    value: document.querySelector('#total-' + name.toLowerCase())
  }));
  const provinceTotals = programs.map(({ name, counts }) => ({
    name,
    total: entries.reduce((total, entry) => total + (counts[entry.label] ?? 0), 0)
  }));

  function update(totals = provinceTotals) {
    for (const { name, value } of cards) {
      const record = totals.find(program => program.name === name);
      value.toggleAttribute('data-message', record?.total === undefined);
      value.textContent = !record ? 'Data tidak tersedia' : record.total === undefined
        ? 'Belum tercantum' : number.format(record.total);
    }
  }

  return { update };
}

export function showUnavailableParticipantCards() {
  for (const value of document.querySelectorAll('.participant-cards dd')) {
    value.setAttribute('data-message', '');
    value.textContent = 'Data tidak tersedia';
  }
}
