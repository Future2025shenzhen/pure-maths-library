export async function loadPracticeData(subject, legacyUrl) {
  const json = async url => {
    const response = await fetch(url);
    if (!response.ok) throw new Error('题库文件不可用');
    return response.json();
  };
  try {
    const bank = (await window.practicePack?.(subject))?.bank || await json(`data/${subject}-practice.json?v=4`);
    if (subject === 'physics' && !Array.isArray(bank.questions[0]?.requiredSections)) {
      throw new Error('Physics practice catalogue is missing chapter metadata');
    }
    let index;
    return {
      bank,
      text: question => index?.[question.id] ?? '',
      loadSearch: () => index ??= json(`data/${subject}-practice-search.json?v=3`)
        .catch(async () => Object.fromEntries((await json(legacyUrl)).questions.map(q => [q.id, q.searchText])))
        .then(values => (index = values))
        .catch(error => { index = undefined; throw error; })
    };
  } catch {
    const bank = await json(legacyUrl);
    return {bank, text: question => question.searchText || ''};
  }
}
