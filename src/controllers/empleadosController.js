const Empleado = require("../models/empleadoModel");

const regexTexto = /^[A-Za-zÀ-ÖØ-öø-ÿ\s'\-]+$/u;
const especialidades = new Set([
  "Clínica médica",
  "Cardiología",
  "Dermatología",
  "Endocrinología",
  "Ginecología y obstetricia",
  "Neurología",
  "Oftalmología",
  "Pediatría",
  "Psiquiatría",
  "Traumatología",
  "Otra"
]);

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

exports.getEmpleados = (req, res) => {
  Empleado.obtenerTodos((err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }

    return res.json({ data: rows });
  });
};

exports.getEmpleadoById = (req, res) => {
  const id = req.params.id;

  Empleado.obtenerPorId(id, (err, empleado) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }

    if (!empleado) {
      return res.status(404).json({ error: "Empleado no encontrado" });
    }

    return res.json({ data: empleado });
  });
};

exports.createEmpleado = (req, res) => {
  const {
    nombre,
    apellido,
    email,
    puesto,
    salario,
    medico_responsable,
    especialidad,
    especialidad_otra,
    fecha_consulta,
    observaciones
  } = req.body;

  if ([nombre, apellido, email, puesto, salario].some((valor) => valor == null)) {
    return res.status(400).json({ error: "Todos los campos son obligatorios" });
  }

  const nombreLimpio = String(nombre).trim();
  const apellidoLimpio = String(apellido).trim();
  const emailLimpio = String(email).trim();
  const puestoLimpio = String(puesto).trim();
  const salarioNumero = Number(salario);

  if (nombreLimpio.length < 2) {
    return res.status(400).json({ error: "El nombre debe tener al menos 2 caracteres" });
  }

  if (!regexTexto.test(nombreLimpio)) {
    return res.status(400).json({ error: "El nombre solo puede contener letras" });
  }

  if (apellidoLimpio.length < 2) {
    return res.status(400).json({ error: "El apellido debe tener al menos 2 caracteres" });
  }

  if (!regexTexto.test(apellidoLimpio)) {
    return res.status(400).json({ error: "El apellido solo puede contener letras" });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLimpio)) {
    return res.status(400).json({ error: "El email no es válido" });
  }

  if (puestoLimpio.length < 2) {
    return res.status(400).json({ error: "El puesto debe tener al menos 2 caracteres" });
  }

  if (!Number.isFinite(salarioNumero) || salarioNumero <= 0) {
    return res.status(400).json({ error: "El salario debe ser un número mayor que 0" });
  }

  if (typeof medico_responsable !== "string" || medico_responsable.trim().length < 2 || medico_responsable.trim().length > 100) {
    return res.status(400).json({ error: "Ingresá el nombre del médico responsable (entre 2 y 100 caracteres)" });
  }

  if (!especialidades.has(especialidad)) {
    return res.status(400).json({ error: "Seleccioná una especialidad válida" });
  }

  let especialidadFinal = especialidad;
  if (especialidad === "Otra") {
    especialidadFinal = typeof especialidad_otra === "string" ? especialidad_otra.trim() : "";
  }
  if (especialidadFinal.length < 2 || especialidadFinal.length > 100) {
    return res.status(400).json({ error: "Ingresá una especialidad válida (entre 2 y 100 caracteres)" });
  }

  if (typeof fecha_consulta !== "string" || !isValidDate(fecha_consulta)) {
    return res.status(400).json({ error: "Ingresá una fecha de atención válida" });
  }

  if (observaciones != null && typeof observaciones !== "string") {
    return res.status(400).json({ error: "Las observaciones deben ser texto" });
  }

  const observacionesLimpias = (observaciones || "").trim();
  if (observacionesLimpias.length > 2000) {
    return res.status(400).json({ error: "Las observaciones no pueden superar los 2000 caracteres" });
  }

  Empleado.obtenerPorEmail(emailLimpio, (err, empleadoExistente) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }

    if (empleadoExistente) {
      return res.status(409).json({ error: "El email ya está registrado" });
    }

    Empleado.crear(
      {
        nombre: nombreLimpio,
        apellido: apellidoLimpio,
        email: emailLimpio,
        puesto: puestoLimpio,
        salario: salarioNumero,
        medico_responsable: medico_responsable.trim(),
        especialidad: especialidadFinal,
        fecha_consulta,
        observaciones: observacionesLimpias
      },
      (error, empleadoCreado) => {
        if (error) {
          return res.status(500).json({ error: error.message });
        }

        return res.status(201).json({
          mensaje: "Empleado creado con éxito",
          data: empleadoCreado
        });
      }
    );
  });
};

exports.updateEmpleado = (req, res) => {
  const id = req.params.id;
  const { nombre, apellido, email, puesto, salario } = req.body;

  Empleado.obtenerPorId(id, (err, empleadoActual) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }

    if (!empleadoActual) {
      return res.status(404).json({ error: "Empleado no encontrado" });
    }

    const nombreFinal = nombre == null ? empleadoActual.nombre : String(nombre).trim();
    const apellidoFinal = apellido == null ? empleadoActual.apellido : String(apellido).trim();
    const emailFinal = email == null ? empleadoActual.email : String(email).trim();
    const puestoFinal = puesto == null ? empleadoActual.puesto : String(puesto).trim();
    const salarioFinal = salario == null ? empleadoActual.salario : Number(salario);

    if (nombreFinal.length < 2) {
      return res.status(400).json({ error: "El nombre debe tener al menos 2 caracteres" });
    }

    if (!regexTexto.test(nombreFinal)) {
      return res.status(400).json({ error: "El nombre solo puede contener letras" });
    }

    if (apellidoFinal.length < 2) {
      return res.status(400).json({ error: "El apellido debe tener al menos 2 caracteres" });
    }

    if (!regexTexto.test(apellidoFinal)) {
      return res.status(400).json({ error: "El apellido solo puede contener letras" });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailFinal)) {
      return res.status(400).json({ error: "El email no es válido" });
    }

    if (puestoFinal.length < 2) {
      return res.status(400).json({ error: "El puesto debe tener al menos 2 caracteres" });
    }

    if (!Number.isFinite(salarioFinal) || salarioFinal <= 0) {
      return res.status(400).json({ error: "El salario debe ser un número mayor que 0" });
    }

    Empleado.obtenerPorEmail(emailFinal, (emailErr, empleadoConEmail) => {
      if (emailErr) {
        return res.status(500).json({ error: emailErr.message });
      }

      if (empleadoConEmail && empleadoConEmail.id !== Number(id)) {
        return res.status(409).json({ error: "El email ya está registrado" });
      }

      Empleado.actualizar(
        id,
        {
          nombre: nombreFinal,
          apellido: apellidoFinal,
          email: emailFinal,
          puesto: puestoFinal,
          salario: salarioFinal
        },
        (updateErr, cambios) => {
          if (updateErr) {
            return res.status(500).json({ error: updateErr.message });
          }

          if (cambios === 0) {
            return res.status(404).json({ error: "Empleado no encontrado" });
          }

          Empleado.obtenerPorId(id, (fetchErr, empleadoActualizado) => {
            if (fetchErr) {
              return res.status(500).json({ error: fetchErr.message });
            }

            return res.json({
              mensaje: "Empleado actualizado correctamente",
              data: empleadoActualizado
            });
          });
        }
      );
    });
  });
};

exports.deleteEmpleado = (req, res) => {
  const id = req.params.id;

  Empleado.eliminar(id, (err, cambios) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }

    if (cambios === 0) {
      return res.status(404).json({ error: "Empleado no encontrado" });
    }

    return res.json({ mensaje: "Empleado eliminado correctamente" });
  });
};