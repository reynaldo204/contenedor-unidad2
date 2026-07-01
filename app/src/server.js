const express = require("express");
const path = require("path");
const { pool, waitForDatabase } = require("./db");

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));

const isChecked = (value) => value === "on";

function buildRegistroPayload(body) {
  return {
    cliente: {
      nombre: body.nombre,
      correo: body.correo,
      fechaRegistro: body.fechaRegistro,
      activo: isChecked(body.activo),
      saldo: Number(body.saldo),
      nivel: body.nivel,
    },
    pedido: {
      producto: body.producto,
      cantidad: Number(body.cantidad),
      fechaPedido: body.fechaPedido,
      entregado: isChecked(body.entregado),
      metodoPago: body.metodoPago,
    },
  };
}

function redirectWithMessage(res, message) {
  res.redirect(`/?msg=${encodeURIComponent(message)}`);
}

app.get("/", async (req, res) => {
  const [[clientesRows], [pedidosRows]] = await Promise.all([
    pool.query("SELECT COUNT(*) AS totalClientes FROM clientes"),
    pool.query("SELECT COUNT(*) AS totalPedidos FROM pedidos"),
  ]);

  res.render("index", {
    totalClientes: clientesRows[0].totalClientes,
    totalPedidos: pedidosRows[0].totalPedidos,
    mensaje: req.query.msg || "",
  });
});

app.post("/registro-simple", async (req, res) => {
  const { cliente, pedido } = buildRegistroPayload(req.body);

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [clienteInsert] = await connection.query(
      `INSERT INTO clientes (nombre, correo, fecha_registro, activo, saldo, nivel)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        cliente.nombre,
        cliente.correo,
        cliente.fechaRegistro,
        cliente.activo,
        cliente.saldo,
        cliente.nivel,
      ]
    );

    await connection.query(
      `INSERT INTO pedidos (cliente_id, producto, cantidad, fecha_pedido, entregado, metodo_pago)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        clienteInsert.insertId,
        pedido.producto,
        pedido.cantidad,
        pedido.fechaPedido,
        pedido.entregado,
        pedido.metodoPago,
      ]
    );

    await connection.commit();
    redirectWithMessage(res, "Registro guardado correctamente");
  } catch (error) {
    await connection.rollback();
    redirectWithMessage(res, `No se pudo guardar: ${error.message}`);
  } finally {
    connection.release();
  }
});

app.get("/registros", async (req, res) => {
  const [rows] = await pool.query(
    `SELECT
      p.id AS pedido_id,
      c.nombre,
      c.correo,
      c.fecha_registro,
      c.activo,
      c.saldo,
      c.nivel,
      p.producto,
      p.cantidad,
      p.fecha_pedido,
      p.entregado,
      p.metodo_pago
    FROM pedidos p
    INNER JOIN clientes c ON c.id = p.cliente_id
    ORDER BY p.id DESC`
  );

  res.render("registros", {
    registros: rows,
    mensaje: req.query.msg || "",
  });
});

async function start() {
  try {
    await waitForDatabase();
    app.listen(PORT, () => {
      console.log(`Servidor web activo en el puerto ${PORT}`);
    });
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}

start();
