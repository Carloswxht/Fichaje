// Las cuentas de horas, sin pantalla. Uso: node pruebas/jornada.test.js
const J = require('../js/jornada.js'), assert = require('assert'), Z = 'Europe/Madrid'; let n = 0, k = 0;
const bien = (t) => { n++; console.log('bien: ' + t); };
const f = (d, h, tipo, mas) => ({ id: 'f' + (++k), u: 1, tipo, hora: new Date(J.instante(d, h, Z)).toISOString(), ...mas });
const js = (fs, cs, ahora) => J.jornadas(J.efectivos({ fichajes: fs, correcciones: cs || [] }), Z, ahora || Date.parse('2027-01-10T12:00:00Z'));
const H = J.HORA;
{ const j = js([f('2026-12-14', '09:00', 'entrada'), f('2026-12-14', '17:30', 'salida')]); assert.equal(j.length, 1); assert.equal(j[0].trabajado, 8.5 * H); assert.equal(J.estado(j), 'fuera'); bien('día normal: 8 h 30 min'); }
{ const j = js([f('2026-12-14', '22:00', 'entrada'), f('2026-12-15', '06:00', 'salida')]); assert.equal(j[0].dia, '2026-12-14'); assert.equal(j[0].trabajado, 8 * H); bien('turno de noche: cuenta entero el día que empieza'); }
{ const j = js([f('2026-10-24', '22:00', 'entrada'), f('2026-10-25', '06:00', 'salida')]); assert.equal(j[0].trabajado, 9 * H); bien('noche del cambio de octubre: 9 horas de verdad'); }
{ const j = js([f('2027-03-27', '22:00', 'entrada'), f('2027-03-28', '06:00', 'salida')], null, Date.parse('2027-04-01T00:00:00Z')); assert.equal(j[0].trabajado, 7 * H); bien('noche del cambio de marzo: 7 horas de verdad'); }
{ const j = js([f('2026-12-14', '09:00', 'entrada'), f('2026-12-14', '13:00', 'pausa'), f('2026-12-14', '13:30', 'vuelta'), f('2026-12-14', '17:00', 'salida')]); assert.equal(j[0].trabajado, 7.5 * H); assert.equal(j[0].pausado, 0.5 * H); bien('la pausa se resta'); }
{ const j = js([f('2026-12-14', '09:00', 'entrada'), f('2026-12-14', '13:00', 'pausa'), f('2026-12-14', '14:00', 'salida')]); assert.equal(j[0].trabajado, 4 * H); bien('salir sin volver de la pausa'); }
{ const j = js([f('2026-12-14', '09:00', 'entrada'), f('2026-12-15', '09:00', 'entrada'), f('2026-12-15', '17:00', 'salida')]); assert.deepEqual(j[0].revisar, ['Falta la salida']); assert.equal(J.total(j), 8 * H); bien('dos entradas seguidas: se marca y no se inventa la salida'); }
{ const j = js([f('2026-12-14', '17:00', 'salida')]); assert.deepEqual(j[0].revisar, ['Falta la entrada']); assert.equal(J.total(j), 0); bien('salida sin entrada: se marca'); }
{ const a = f('2026-12-14', '09:00', 'entrada'), s = f('2026-12-14', '17:30', 'salida');
  const c = (id, mas) => ({ id, u: 1, clase: 'hora', de: s.id, hora: new Date(J.instante('2026-12-14', '18:00', Z)).toISOString(), estado: 'aprobada', pedida_at: '2026-12-15T08:00:00Z', resuelta_at: '2026-12-15T09:00:00Z', ...mas });
  let j = js([a, s], [c('c1')]); assert.equal(j[0].trabajado, 9 * H); assert.equal(J.hora(j[0].eventos[1].original, Z), '17:30'); bien('corrección aprobada: cuenta la nueva y se conserva la original');
  j = js([a, s], [c('c1', { estado: 'pendiente', resuelta_at: undefined })]); assert.equal(j[0].trabajado, 8.5 * H); assert(j[0].eventos[1].pendiente); bien('pendiente: aún no cambia las horas');
  j = js([a, s], [c('c1', { estado: 'rechazada' })]); assert.equal(j[0].trabajado, 8.5 * H); bien('rechazada: no cambia nada');
  j = js([a, s], [c('c2', { resuelta_at: '2026-12-16T09:00:00Z', hora: new Date(J.instante('2026-12-14', '19:00', Z)).toISOString() }), c('c1')]); assert.equal(j[0].trabajado, 10 * H); bien('dos correcciones: vale la última aprobada');
  j = js([a, s, f('2026-12-14', '17:31', 'salida')], [c('c1', { clase: 'anular', de: 'f' + k, hora: undefined })]); assert.equal(j.length, 1); bien('fichaje por error anulado: no cuenta');
  j = js([a], [{ id: 'c9', u: 1, clase: 'anadir', tipo: 'salida', hora: s.hora, estado: 'aprobada', pedida_at: '2026-12-15T08:00:00Z', resuelta_at: '2026-12-15T09:00:00Z' }, c('c10', { de: 'c9', resuelta_at: '2026-12-16T09:00:00Z' })]); assert.equal(j[0].trabajado, 9 * H); bien('fichaje olvidado añadido, y luego corregido'); }
{ const a = f('2026-12-14', '09:00', 'entrada'), t = (h) => Date.parse(a.hora) + h * H; let j = js([a], [], t(3)); assert.equal(J.estado(j), 'trabajando'); assert.equal(j[0].trabajado, 3 * H); j = js([a], [], t(20)); assert(j[0].larga); assert.equal(J.estado(j), 'trabajando'); assert.equal(J.total(j), 0); bien('jornada olvidada abierta: avisa y no suma horas falsas'); }
assert.equal(J.lunes('2026-12-27'), '2026-12-21'); assert.equal(J.finDeMes('2026-02-10'), '2026-02-28'); assert.equal(J.hora(Date.parse('2026-07-01T07:00:00Z'), Z), '09:00'); bien('fechas');
{ const t = J.turno({ 1: ['22:00', '06:00'], 2: ['09:00', '14:00', '17:00', '20:00'], 3: ['18:00', '20:00', '22:00', '02:00'] }, '2026-12-14', Z); assert.equal(t[0][1] - t[0][0], 8 * H); assert.equal(J.turno({ 3: ['18:00', '20:00', '22:00', '02:00'] }, '2026-12-16', Z)[1][1] - J.instante('2026-12-16', '22:00', Z), 4 * H); assert.equal(J.horasSemana({ 1: ['22:00', '06:00'], 2: ['09:00', '14:00', '17:00', '20:00'] }), 16 * H); bien('turnos de noche y partidos'); }
console.log(`TODO BIEN: ${n} comprobaciones de las horas`);
